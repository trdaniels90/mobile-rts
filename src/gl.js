'use strict';
const texUrl = (f) => 'textures/' + f + '.webp';   // (the terrain pack's ground textures, Copper Bluffs: detBind)
// The WebGL renderer (branch claude/webgl; plan: plans/webgl-renderer.md). Drawing only: rules, saves and online play do not
// change. ?gl=off (or no WebGL2, or a lost context) draws everything the 2D way as before.
// Stage 1: the ground. The tiles makeGround paints (art.js, G.ground.gl) are textures, laid on a mesh over the world grid
// lifted by the raised ground (look.js gLift, craters left out as there), every GL_STEP world px, with depth so a hill hides
// the ground behind it. The wrecks layer ('d') and the look's soft patches (look.js patchPic, soft-light) are mixed in by the
// shader. The result is put into the 2D view canvas as its ground (ui.js draw), so everything drawn after it is unchanged.
const GLR = (() => {
  const q = typeof location !== 'undefined' ? location.search : '';
  // WebGL is the only way the game draws for players (owner, 2026-11-22: "remove the option to toggle webgl. I want that to
  // be the only option always"): the menu's switch and the rh-gl preference are gone, and a crash no longer switches it off.
  // The crash guard still notes one: rh-gl-live is set while WebGL draws on a visible page and cleared when the page is
  // hidden or closed, so finding it set at launch means the page died drawing (R.crashed, R.crashedAt for the match report).
  // The 2D way is kept only underneath: for a device with no WebGL2 or a lost context (else a black screen), and ?gl=off
  // for comparing the two in development (tools/look/gl-compare.js).
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} return null; };
  let crashed = false;
  if (typeof document !== 'undefined') {
    if (ls('rh-gl') !== null) ls('rh-gl', null);   // (an old "WebGL graphics: off" choice, or a crash's switch-off)
    if (ls('rh-gl-live') === '1') { crashed = true; ls('rh-gl-crash', String(Date.now())); ls('rh-gl-live', null); }
  }
  const R = { on: typeof document !== 'undefined' && !/[?&]gl=off\b/.test(q), ground: () => false, frames: 0, crashed };
  R.crashedAt = () => +ls('rh-gl-crash') || 0;
  let live = false;
  const unlive = () => { if (live) { live = false; ls('rh-gl-live', null); } };
  if (typeof document !== 'undefined') {
    addEventListener('pagehide', unlive);
    document.addEventListener('visibilitychange', () => { if (document.hidden) unlive(); });
  }
  const note = (w) => { try { if (typeof Report !== 'undefined' && Report.crumb) Report.crumb('gl ' + w); } catch (_) {} };   // (the black box, report.js)
  // WebGL stopping mid-game (a lost context, as after a graphics driver reset, or a stage throwing): R.lost for the match
  // report (report.js frameStats `glLost`): the first loss's reason, game time and match, and how many. The page draws the
  // 2D way from then on (`failed`), so the report's `gl` (GLR.on, what was asked for) cannot show it.
  const lose = (why) => {
    try {
      if (!R.lost) R.lost = { why: String(why).slice(0, 80), t: typeof G === 'object' && G ? Math.round(G.t) : null,
        match: typeof Report !== 'undefined' ? Report.matchId || null : null, n: 0 };
      R.lost.n++;
    } catch (_) {}
  };
  R.markLive = () => { if (!live && !document.hidden) { live = true; ls('rh-gl-live', '1'); } };
  // ?gl=stats (stage 5, for measuring on a phone; with ?gl=off too): frames a second, the draw's CPU time a frame (art.js
  // drawParts, summed), which way the frame was drawn, and WebGL's quads and draw calls, twice a second in a corner.
  // (#glstats too: a claude.ai artifact passes only the address's #name to the page. A button switches the same battle
  // between WebGL and the 2D way, GLR.paused, to compare on one phone.)
  if (/[?&]gl=stats\b/.test(q) || /[?&]glstats\b/.test(q) || (typeof location !== 'undefined' && /glstats/.test(location.hash)) || (typeof GL_STATS !== 'undefined' && GL_STATS)) {
    const T = ['gnd', 'tsh', 'crag', 'list', 'sort', 'tree', 'bld', 'unit', 'misc', 'edge', 'fx', 'air', 'gpu', 'bars', 'blit', 'night', 'wthr'];
    let box = null, n = 0, ms = 0, worst = 0, t0 = performance.now();
    const tick = () => {
      requestAnimationFrame(tick);
      if (typeof drawParts !== 'object' || typeof document === 'undefined') return;
      let d = 0; for (const k of T) d += drawParts[k] || 0;
      n++; ms += d; worst = Math.max(worst, d);
      const now = performance.now();
      if (now - t0 < 500) return;
      if (!box) {
        const w = document.createElement('div'); w.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(var(--ts, 0px) + 4px);z-index:99;display:flex;gap:6px;align-items:center;pointer-events:none';
        box = document.createElement('div'); box.style.cssText = 'font:11px/1.3 monospace;color:#cfe;background:rgba(0,0,0,0.6);padding:2px 5px;white-space:pre';
        w.appendChild(box);
        if (R.on) {
          const b = document.createElement('button'); b.textContent = '2D / WebGL';
          b.style.cssText = 'pointer-events:auto;font:12px monospace;min-height:32px;padding:0 10px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
          b.addEventListener('click', (e) => { e.stopPropagation(); R.paused = !R.paused; });
          w.appendChild(b);
        }
        document.body.appendChild(w);
      }
      box.textContent = `${(n * 1000 / (now - t0)).toFixed(0)} fps  draw ${(ms / n).toFixed(1)} ms (worst ${worst.toFixed(1)})\n${R.on && R.lit ? `WebGL ${R.quads || 0} quads ${R.calls || 0} calls` : '2D way'}`;
      n = 0; ms = 0; worst = 0; t0 = now;
    };
    requestAnimationFrame(tick);
  }
  if (!R.on) return R;
  const GL_STEP = 16, TEX_MAX = 140;
  // HD graphics (art.js HD): the frame (the scene, its depth and normals, the lit frame) is RS times the view's size, so the
  // HD sprites' pixels show. Everything is still placed in view pixels (uSize stays the view's size): only the
  // framebuffers and viewports are RS times larger, and the light pass works its view position back (uRS).
  // RS0 is the starting scale; RS drops to 1 for the rest of a battle when the GPU cannot keep up (frameTick below).
  // ?motionrs=N (motion test only, ui.js MOTION): the frame N times the view's size whatever HD says, so sprites are placed
  // on a grid N times finer (A/B for unit motion at high zoom; the art is the same, only where it sits).
  // (#motiontest-2x / #motiontest-3x too: a claude.ai artifact passes only a plain #name to the page)
  const address = typeof location !== 'undefined' ? location.search + location.hash : '';
  const RSQ = /(?:[?&#]motionrs=|motiontest-)([1-4])x?\b/.exec(address);
  const hd = typeof HD !== 'undefined' && HD.on;
  const subpixel = !hd && /[?&#](?:motionsubpixel=1|motiontest-subpixel)\b/.test(address);
  const baseline = /[?&#]motiontest\b/.test(address) && !/[?&#]motiontest-default\b/.test(address);
  const desktopMotion = !baseline && !hd && !subpixel && typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches;
  // #motiontest-units2x (prototype, motion test only): the frame, ground and light stay at 1x; the units (their pictures,
  // shadows and ground rings: art.js drawUnitBody sets R.u2on) are placed on a grid U2 times finer and drawn into a layer of
  // their own U2 times the view's size, lit by the same light buffers and laid over the 1x frame by present. Hills hide
  // them through the 1x ground's depth (copied up); what is drawn over a unit after it (buildings in front, trees, the
  // shroud) cuts it out of the layer. Additive and multiplied effects over a unit do not (they stay under it).
  const U2 = /[?&#]motiontest-units2x\b|[?&]units2x\b/.test(address) ? 2 : 0;
  const motionSampling = !!RSQ || desktopMotion || !!U2;
  const RS0 = U2 ? 1 : RSQ ? +RSQ[1] : hd ? HD.K : desktopMotion ? 2 : 1;
  R.u2 = U2;
  R.rsq = RSQ ? +RSQ[1] : 0;
  R.rsStart = RS0;
  R.subpixel = subpixel && RS0 === 1;
  let RS = RS0;
  R.rs = RS; R.rsDown = null;
  let FW = 1, FH = 1, cv = null, gl = null, P = null, loc = null, failed = false;
  const VS = `#version 300 es
in vec2 aP; in float aD; in vec2 aW; in vec2 aN; uniform vec2 uCam, uSize; out vec2 vW; out vec2 vN;
void main() { vec2 s = (aP - uCam) / uSize * 2.0 - 1.0; gl_Position = vec4(s.x, -s.y, aD, 1.0); vW = aW; vN = aN; }`;
  const FS = `#version 300 es
precision highp float; in vec2 vW; in vec2 vN; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;
uniform sampler2D uT, uD, uLow, uPatch, uPv; uniform vec2 uT0, uS0, uSS; uniform float uTile, uWorld, uLowOnly, uPatchK, uPatchS, uPvOn, uPvS, uFade, uRes, uQ;
uniform sampler2D uWa, uWb; uniform float uWater, uWm, uWet, uRain, uTime, uSnowy;
uniform highp sampler2DArray uDet; uniform float uDetK, uDetSnow; uniform sampler2D uGrassT, uDirtT, uRockyT, uCellT, uDryT, uGRockT, uSandT, uWaterT; uniform float uGrassK, uTimeG, uV6, uV7, uV8, uV11;
float vno(vec2 p);
const float GRASS_GAIN = ${TERRAIN_TUNE_SET.grassGain.toFixed(3)};   // (the grass texture's brightness, apart from the colour grade: art.js TERRAIN_TUNE)
const float GRASS_VAR = ${TERRAIN_TUNE_SET.grassVar.toFixed(3)};
const float GRASS_DETAIL = ${TERRAIN_TUNE_SET.grassDetail.toFixed(3)};   // (structural pass: small tufts and patches, and a third layer against the repeat)   // (slow, irregular light and yellower drifts in it, never brown)
// Photo detail (textures/ground-detail.webp, CC0 photos from Poly Haven, each layer's colour averaging mid grey): the
// painted ground multiplied by the photo of what it looks like it is (grass, earth, sand, snow, picked by its colour),
// at two scales turned against each other so the repeat does not show.
vec3 detail(vec3 c, vec2 w) {
  if (uDetK <= 0.0 && uGrassK <= 0.0) return c;
  vec4 cellV8 = uV8 > 0.5 ? texture(uCellT, w / uWorld) : vec4(0.0);   // (V8: green, tracks; blue, ramps)
  float lum = dot(c, vec3(0.3, 0.59, 0.11)), sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float sn = max(smoothstep(0.5, 0.7, lum) * (1.0 - smoothstep(0.07, 0.16, sat)), uDetSnow * smoothstep(0.35, 0.55, lum));
  float gr = smoothstep(-0.03, 0.03, c.g - c.r) * (1.0 - sn), sa = smoothstep(0.42, 0.58, lum) * (1.0 - sn) * (1.0 - gr);
  float di = max(0.0, 1.0 - sn - gr - sa);
  // (concrete: a grey with next to no colour, Copper Bluffs' pads, is left as painted, not taken for earth or grass)
  float co = (1.0 - smoothstep(0.05, 0.09, sat)) * (1.0 - sn);   // (V2: wide enough for the pads' weathered grey)
  gr *= 1.0 - co; sa *= 1.0 - co; di *= 1.0 - co;
  // (not water: its blue, deep in the painted colour, read as grass and the pond came out as a meadow)
  float wet = smoothstep(0.0, 0.06, c.b - max(c.r, c.g) * 0.8);
  gr *= 1.0 - wet; sa *= 1.0 - wet; di *= 1.0 - wet; sn *= 1.0 - wet;
  vec2 a = w / 72.0, b = mat2(0.8, -0.6, 0.6, 0.8) * w / 181.0 + 0.37;
  vec3 d = vec3(0.0);
  if (gr > 0.01) d += gr * mix(texture(uDet, vec3(a, 0.0)).rgb, texture(uDet, vec3(b, 0.0)).rgb, 0.4);
  if (di > 0.01) d += di * mix(texture(uDet, vec3(a, 1.0)).rgb, texture(uDet, vec3(b, 1.0)).rgb, 0.4);
  if (sa > 0.01) d += sa * mix(texture(uDet, vec3(a, 2.0)).rgb, texture(uDet, vec3(b, 2.0)).rgb, 0.4);
  if (sn > 0.01) d += sn * mix(texture(uDet, vec3(a, 3.0)).rgb, texture(uDet, vec3(b, 3.0)).rgb, 0.4);
  d += vec3(0.502) * max(0.0, 1.0 - sn - gr - sa - di);   // (water and anything else none of the four: left as painted)
  d = mix(vec3(dot(d, vec3(0.333))), d, 0.5);   // (mostly its light and shade: the painted colour stays the map's)
  vec3 r = c * mix(vec3(1.0), d * 1.992, uDetK);
  // The owner's painted grass (textures/grass-pic.webp, from their own reference picture): it takes the place of the painted
  // grass, with the painted ground's light and shade (hills, worn edges, patches) kept on it.
  if (uGrassK > 0.0 && gr > 0.01) {
    vec3 t = mix(texture(uGrassT, w / 60.0).rgb, texture(uGrassT, mat2(0.8, -0.6, 0.6, 0.8) * w / 137.0 + 0.31).rgb, 0.25);   // (the owner's grass tile, 2026-11-29)
    // (V8 Phase 1, Copper Bluffs: the tile larger on the ground (96 px a repeat, not 60: at play zoom a 60 px repeat put ~7
    // texels on each screen pixel, so its blades were averaged into a carpet), and its two turned copies switched between
    // in patches instead of averaged (an average halves the blades' contrast))
    if (uV8 > 1.5) t = mix(texture(uGrassT, w / 192.0).rgb, texture(uGrassT, mat2(0.8, -0.6, 0.6, 0.8) * w / 233.0 + 0.31).rgb, smoothstep(0.44, 0.56, vno(w / 300.0 + 2.9)));   // (V8 Phase 2: the supplied tile, 8 cells a repeat as drawn for)
    else if (uV8 > 0.5) t = mix(texture(uGrassT, w / 96.0).rgb, texture(uGrassT, mat2(0.8, -0.6, 0.6, 0.8) * w / 121.0 + 0.31).rgb, smoothstep(0.44, 0.56, vno(w / 150.0 + 2.9)));
    float sh = clamp(lum / 0.40, 0.8, 1.2);   // (narrow: the reference picture's grass is even)
    // the owner's map picture (2026-11-28): a clear green, not olive (its grass averages (87, 100, 25)), in broad patches of
    // lighter yellow-green meadow and deeper green, a few hundred px across
    float mv = vno(w / 190.0) * 0.6 + vno(w / 75.0 + 7.3) * 0.4;
    // (the owner's textures, 2026-11-29: green grass, dry grass in broad patches through it, and here and there grass with stones)
    vec3 dry = texture(uDryT, w / 64.0 + 0.17).rgb, gro = texture(uGRockT, w / 70.0 + 0.41).rgb;
    if (uV8 < 1.5) t = mix(t, dry, smoothstep(0.6, 0.82, mv) * (uV8 > 0.5 ? 0.22 * (1.0 - cellV8.b) : 0.6));   // (V2: dry patches fewer and fainter: less brown; V8: fainter still, none on the ramps)
    if (uV8 > 1.5) {   // (V8 Phase 2: the dry-grass slot holds the worn grass: on the ramps, beside the tracks (uCellT green, the grass
      // pixels there) and in a few soft patches; the stony-grass slot holds the track earth, so no stony patches here)
      vec3 worn = texture(uDryT, w / 176.0 + 0.17).rgb;
      t = mix(t, worn, clamp(max(max(cellV8.b * 0.38, cellV8.g * 0.45), smoothstep(0.66, 0.86, mv) * 0.25), 0.0, 0.5));
    } else
    t = mix(t, gro, smoothstep(0.74, 0.86, vno(w / 260.0 + 3.7) * 0.7 + vno(w / 90.0 + 1.9) * 0.3));
    if (GRASS_DETAIL > 0.0 && uV8 < 0.5) {   // (a third, turned layer of the tile breaks its 60 px repeat; small, zero-mean tufts, darker clumps and sunlit blades)
      t = mix(t, texture(uGrassT, mat2(-0.47, 0.88, -0.88, -0.47) * w / 97.0 + 0.53).rgb, 0.22 * GRASS_DETAIL);
      float tf = vno(w / 7.0 + 1.7), cl = vno(w / 19.0 + 4.2);
      t *= 1.0 + ((tf - 0.5) * 0.16 + (smoothstep(0.62, 0.8, cl) - 0.18) * -0.18 + (smoothstep(0.7, 0.85, vno(w / 4.0)) - 0.15) * 0.12) * GRASS_DETAIL;
    }
    if (uV8 > 0.5) {   // (V8: small clumps a few pixels across on screen: darker tufts and sunlit tips, in two sizes, from the ground's own
      // position (no texture), with a slow change in how dense they are; and a touch richer green, less yellow)
      float c1 = vno(w / 2.6 + 0.7), c2 = vno(w / 5.5 + 4.1), dens = 0.6 + 0.4 * vno(w / 64.0 + 8.3);
      t *= 1.0 + ((smoothstep(0.58, 0.82, c1) - 0.2) * 0.1 - (smoothstep(0.6, 0.86, c2) - 0.18) * 0.2) * dens * (uV8 > 1.5 ? 0.4 : 1.0);   // (Phase 2: the tile has its own clumps)
      t *= uV8 > 1.5 ? vec3(0.99, 0.97, 1.4) : vec3(0.97, 1.01, 0.86);   // (Phase 2: the supplied grass has little blue (17 of 34 asked): a little back)
      t = mix(t, t * vec3(0.93, 0.98, 0.95), cellV8.b * 0.8);   // (the ramps: no sunny yellow)
      if (uV8 > 2.5) {   // (Phase 3: broad, soft meadow light and shade, a few hundred px across; the darker drifts a deeper green, the
        // lighter not yellower; about even on average)
        float mv8 = vno(w / 430.0 + 1.3) * 0.6 + vno(w / 180.0 + 6.1) * 0.4;
        t *= 1.0 + (mv8 - 0.5) * 0.18;
        t = mix(t, t * vec3(0.93, 1.0, 0.9), smoothstep(0.5, 0.3, mv8) * 0.6);
      }
    }
    t *= GRASS_GAIN;   // (the grass's own brightness, apart from the grade)
    if (uV11 > 0.5) {   // (V11 Phase 3, Copper Bluffs: the grass a warm olive, not lime: a little less saturated, green down and red up;
      // richer midtones (a gentle curve about the grass's middle) and more of the painted shade kept (sh below), so the baked shade
      // under woods, rocks and crag feet reads as depth)
      float lt = dot(t, vec3(0.3, 0.59, 0.11));
      t = mix(vec3(lt), t, 0.88) * vec3(1.045, 0.955, 1.02);
      t = 0.36 + (t - 0.36) * 1.1;
    }
    t *= 1.0 + (vno(w / 170.0) - 0.5) * GRASS_VAR * 2.0 + (vno(w / 47.0 + 5.1) - 0.5) * GRASS_VAR;
    t = mix(t, t * vec3(1.06, 1.04, 0.84), smoothstep(0.55, 0.85, vno(w / 230.0 + 2.3)) * GRASS_VAR * 3.0);
    // (V7 Phase 1, Copper Bluffs only: low growth painted in a deep green no grass has (green over red above about 1.6;
    // grass reaches 1.43) keeps more of its painted light and shade, so shrubs, the forest floor and contact shadows show
    // through the grass texture: darker below, lit on top, a deeper green)
    if (uV7 > 0.5) { float lv = smoothstep(1.45, 1.62, c.g / max(c.r, 0.02)) * (1.0 - wet); sh = mix(sh, clamp(lum / 0.40, 0.38, 1.4), lv); t *= mix(vec3(1.0), vec3(0.8, 0.97, 0.7), lv); }
    if (uV8 > 0.5) sh = min(sh, mix(1.2, 1.06, cellV8.b));   // (V8: the lit side of a ramp not bleached)
    if (uV11 > 0.5) sh = min(sh, clamp(lum / 0.40, 0.66, 1.2));   // (V11 Phase 3: darker painted shade comes through)
    r = mix(r, t * sh, gr * uGrassK);
  }
  // bare earth and sand: a photo of a trodden path (textures/dirt-pic.webp, Poly Haven CC0) in the map picture's tan, pebbles
  // and a few tufts in it, instead of the painted earth's smooth colour
  if (uGrassK > 0.0 && di + sa > 0.01) {
    vec3 t = mix(texture(uDirtT, w / 64.0).rgb, texture(uSandT, w / 64.0 + 0.29).rgb, sa / max(di + sa, 1e-3));   // (the owner's dirt and sand, 2026-11-29)
    float sh = clamp(lum / 0.50, 0.75, 1.25);
    if (uV8 > 0.5) {   // (V8: on the tracks (uCellT green) and ramps (blue): the earth, never the bright sand; a muted brown-ochre, and
      // more of the painted light kept, so the faint ruts and the grass creeping in show)
      float rdk = max(cellV8.g, cellV8.b);
      vec3 dt = uV8 > 1.5 ? mix(texture(uGRockT, w / 144.0).rgb, texture(uGRockT, mat2(0.8, -0.6, 0.6, 0.8) * w / 173.0 + 0.4).rgb, smoothstep(0.44, 0.56, vno(w / 260.0 + 5.3))) * (uV8 > 2.5 ? vec3(1.3, 1.44, 1.38) : vec3(1.2, 1.31, 1.3))   // (Phase 3: toward the target's (160, 133, 65))   // (V8 Phase 2: the supplied track earth, 6 cells a repeat)
        : mix(texture(uDirtT, w / 72.0).rgb, texture(uSandT, mat2(0.8, -0.6, 0.6, 0.8) * w / 90.0 + 0.4).rgb, 0.5) * vec3(1.06, 1.17, 0.96);   // (the dirt tile alone is red-brown: half the sand's ochre in it, less blue)
      t = mix(t, dt, rdk);
      sh = mix(sh, clamp(lum / 0.5, 0.55, 1.16), rdk);
    }
    r = mix(r, t * sh, (di + sa) * uGrassK);
    if (uV8 > 1.5) r = mix(r, texture(uDryT, w / 176.0 + 0.17).rgb * GRASS_GAIN * vec3(0.99, 0.97, 1.4) * clamp(lum / 0.42, 0.8, 1.06), (uV8 > 2.5 ? max(cellV8.b, cellV8.a) : cellV8.b) * (1.0 - cellV8.g) * (uV8 > 2.5 ? 0.72 : 0.6) * (di + sa) * uGrassK);   // (Phase 3: also the sandy patches a few cells from a crag's foot (uCellT alpha); the foot itself, its scree and talus, as they are)   // (V8 Phase 2: bare patches on a ramp (not its track) mostly the worn grass: a grassy slope, a little worn)
  }
  // open water: the owner's water texture, drifting slowly, with the painted water's light and dark (deep, shallow) kept
  if (uGrassK > 0.0 && wet > 0.01) {
    vec2 q = w / 90.0 + vec2(uTimeG * 0.006, uTimeG * 0.0025);
    vec3 t = mix(texture(uWaterT, q).rgb, texture(uWaterT, mat2(0.8, -0.6, 0.6, 0.8) * w / 133.0 - vec2(uTimeG * 0.004, 0.0)).rgb, 0.35);
    if (uV6 > 1.5 && uV6 < 2.5) {   // (V6 Phase 2: the repeat and drift damped toward the texture's own mean (its smallest mip), with a third, still, turned layer at another scale, so no repeat lines up)
      vec3 tm = textureLod(uWaterT, w / 90.0, 9.0).rgb, t3 = texture(uWaterT, mat2(0.6, 0.8, -0.8, 0.6) * w / 211.0 + 0.17).rgb;
      t = tm + (t - tm) * 0.45 + (t3 - tm) * 0.2;
    }
    r = mix(r, t * (uV6 > 2.5 ? 1.0 : 1.25) * clamp(lum / 0.3, 0.8, 1.25), wet * uGrassK * smoothstep(0.08, 0.3, c.b - c.r));
    if (uV6 > 2.5) r = mix(r, r * vec3(1.78, 1.37, 1.23) * (1.0 + (vno(w / 41.0 + vec2(uTimeG * 0.03, uTimeG * 0.012)) - 0.5) * 0.05 + (vno(w / 13.0 - vec2(uTimeG * 0.02, 0.0)) - 0.5) * 0.02), wet * smoothstep(0.08, 0.3, c.b - c.r));   // (only real water: "wet" alone also took neutral grey (concrete) and the crags' cool stone, and tinted them; V6 Phase 4 fix)   // (the supplied tile: calibrated so it shows on screen as its own colour (the light and the scene's grade darken and cool water: measured 30,49,78 for a 54,67,96 tile), only the soft ripples)
    else if (uV6 > 0.5) {   // (V6: the target's muted slate blue: less saturated, a touch warmer; measured (38,60,96) -> about (53,65,94))
      vec3 sl = mix(r, vec3(dot(r, vec3(0.3, 0.59, 0.11))), 0.32) * vec3(1.27, 1.16, 1.18);
      if (uV6 > 1.5) {   // (Phase 2: softer, broader ripples; the texture itself damped where it is sampled, above)
        sl *= 1.0 + (vno(w / 41.0 + vec2(uTimeG * 0.03, uTimeG * 0.012)) - 0.5) * 0.05 + (vno(w / 13.0 - vec2(uTimeG * 0.02, 0.0)) - 0.5) * 0.02;
      } else sl *= 1.0 + (vno(w / 23.0 + vec2(uTimeG * 0.05, uTimeG * 0.02)) - 0.5) * 0.06;   // (slow, faint ripples of light)
      r = mix(r, sl, wet * smoothstep(0.08, 0.3, c.b - c.r));   // (only real water: V6 Phase 4 fix, as above)
    }   // (the owner's second water tile, 2026-11-29, is already the deep navy of their map picture: lifted only a little; the first was darker, 2.1)
  }
  // rocky ground round the rock outcrops (uCellT: a texel a cell, 1 on loose rock cells), its edge ragged
  if (uGrassK > 0.0) {
    float rk = smoothstep(0.3, 0.6, texture(uCellT, w / uWorld).r + (vno(w / 9.0) - 0.5) * 0.35 + (vno(w / 3.5) - 0.5) * 0.12) * (1.0 - wet);
    if (rk > 0.01) r = mix(r, texture(uRockyT, w / 52.0).rgb * clamp(lum / 0.42, 0.8, 1.2), rk * uGrassK);
  }
  return r;
}
// (a hash with no sin(): sin of large numbers loses precision on GPUs and the noise turned to speckle far into the map)
float hsh(vec2 p) { vec3 q = fract(vec3(mod(p, 4096.0).xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vno(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), u.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), u.x), u.y); }
// Rain on standing water: rings spreading from drops, a few per cell of a 9 px grid (two grids, offset), each its own time.
float rings(vec2 p) {
  float r = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 g = p / 9.0 + float(k) * vec2(0.37, 0.61), id = floor(g), f = fract(g) - 0.5 - (vec2(hsh(id), hsh(id + 7.0)) - 0.5) * 0.5;
    float t = fract(uTime * (0.7 + hsh(id + 3.0) * 0.6) + hsh(id + 5.0)), d = length(f * vec2(1.0, 1.35));
    r += smoothstep(0.05, 0.0, abs(d - t * 0.48)) * (1.0 - t) * step(hsh(id + 11.0), 0.25 + uRain * 0.6);
  }
  return r;
}
// The rain's water on the ground (look.js flowing water: depth, how much runs and which way, per cell, smoothed between
// cells): wet ground darker and a little glossy, pools whose edges follow the water (a little noise, no stamped shapes)
// reflecting the overcast sky with rings from the rain, and where water runs its surface sliding downhill (a flow map:
// two layers of ripple noise moving along the flow, blended so neither jumps back).
vec3 water(vec3 c, vec2 w) {
  vec4 a = mix(texture(uWa, w / uWorld), texture(uWb, w / uWorld), uWm);
  float depth = a.r * 2.0, flux = a.g; vec2 dir = a.ba * 2.0 - 1.0;
  float wetL = uWet * (0.6 + 0.4 * smoothstep(0.02, 0.18, depth + flux * 0.25));
  c *= 1.0 - 0.24 * wetL; c = mix(c, c * vec3(0.93, 0.97, 1.03), wetL * 0.6);   // soaked: darker, a little cooler
  float e = depth + (vno(w / 6.0) - 0.5) * 0.12 + (vno(w / 2.2) - 0.5) * 0.05 + (hsh(floor(w)) - 0.5) * 0.012;
  float pool = smoothstep(0.205, 0.222, e), rim = smoothstep(0.16, 0.205, e) * (1.0 - pool), shore = pool * (1.0 - smoothstep(0.222, 0.245, e));
  vec3 sky = uSnowy > 0.5 ? vec3(0.62, 0.68, 0.76) : vec3(0.5, 0.58, 0.64);
  // running water: ripple noise carried along the flow
  // Running water, in the flow's own frame (along it, across it): each of the four nearest cells' patterns with that cell's
  // own direction, blended (a direction smoothed between cells, turning every pixel, scrambled the pattern into speckle).
  ivec2 N = textureSize(uWa, 0); float cp = uWorld / float(N.x);
  vec2 cf = w / cp - 0.5, fw = fract(cf); ivec2 i0 = ivec2(floor(cf));
  float ph = fract(uTime * 0.45), ph2 = fract(uTime * 0.45 + 0.5), sp = 10.0 + flux * 16.0, run = 0.0, riv = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1), ci = clamp(i0 + o, ivec2(0), N - 1);
    vec4 tq = mix(texelFetch(uWa, ci, 0), texelFetch(uWb, ci, 0), uWm);
    vec2 d = tq.ba * 2.0 - 1.0; d = length(d) > 0.01 ? normalize(d) : vec2(0.0, 1.0);
    vec2 pp = vec2(-d.y, d.x); float al = dot(w, d), ac = dot(w, pp);
    float wk = (o.x == 1 ? fw.x : 1.0 - fw.x) * (o.y == 1 ? fw.y : 1.0 - fw.y);
    float n1 = vno(vec2((al - ph * sp) / 5.0, ac / 1.3) + 3.1), n2 = vno(vec2((al - ph2 * sp) / 5.0, ac / 1.3) + 9.7);
    run += mix(n1, n2, abs(2.0 * ph - 1.0)) * wk;
    riv += vno(vec2(ac / 3.0, al / 14.0) + vno(w / 9.0) * 1.5) * wk;
  }
  float runK = smoothstep(0.3, 0.75, flux) * wetL;
  // the pool: dark (the ground dimly under it) with the grey sky's sheen drifting over it, a thin bright line at its edge
  float sheen = 0.45 + 0.55 * smoothstep(0.25, 0.85, vno(w / 15.0 + vec2(uTime * 0.02, 0.0)));
  vec3 wcol = mix(vec3(0.17, 0.22, 0.25), c, 0.22) + sky * 0.34 * sheen;
  float rr = rings(w) * uRain;
  wcol += vec3(0.75, 0.82, 0.88) * (rr * 0.32 + smoothstep(0.62, 0.8, run) * runK * 0.2);
  c = mix(c, c * 0.66, rim);   // the soaked mud round it
  c = mix(c, wcol, pool);
  c += sky * shore * 0.35;
  // water running down a slope: a glossy film along its way (edges broken by noise), with the moving shimmer on it
  // rivulets: narrow lines of water along the flow, wandering (noise across the flow, stretched along it), more of them
  // and wider where more runs
  float film = runK * (1.0 - pool) * smoothstep(0.73 - flux * 0.15, 0.81 - flux * 0.12, riv);
  c = mix(c, c * 0.62 + sky * 0.2, film);
  c += vec3(0.72, 0.8, 0.87) * smoothstep(0.55, 0.8, run) * film * 0.55;
  return c;
}
float sl(float b, float s) { float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b); return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b); }
void main() {
  // (the motion test, uQ = its frame scale: the ground is read at the middle of each view pixel, so a finer frame shows the
  // same ground as the 1x one and only where sprites sit changes)
  vec2 W = vW;
  if (uQ > 1.0) { vec2 fc = gl_FragCoord.xy, d = (floor(fc / uQ) + 0.5) * uQ - fc; W = vW + dFdx(vW) * d.x + dFdy(vW) * d.y; }
  // (never past the map's last pixel: the tiles are painted with sand beyond it, which showed as a dotted line along the edge)
  W = clamp(W, vec2(0.5), vec2(uWorld - 0.5));
  vec2 uv = (W - uT0) / uTile;
  if (uRes > 0.5) {   // (stage 6: the compressed sheet, uT, with the tile's overlay of marks, uD, premultiplied)
    vec3 b = texture(uT, (W - uS0) / uSS).rgb; vec4 v = texture(uD, uv);
    vec3 g = detail(b, W) * (1.0 - v.a) + v.rgb; if (uWater > 0.5) g = water(g, W);   // (detail: the terrain pack's maps only; else it returns b)
    o = vec4(g, 1.0); o1 = vec4(vN * 0.5 + 0.5, 0.0, 1.0); return;
  }
  // The stand-in for a tile not uploaded yet: the blurred preview where it is done, else a pixel a cell; a tile just in
  // fades in over it (uFade 0 to 1) rather than popping in.
  vec4 lo = uPvOn > 0.5 ? texture(uPv, W / uPvS) : texture(uLow, W / uWorld);
  vec4 c = uLowOnly > 0.5 ? lo : texture(uT, uv);
  vec4 d = texture(uD, uv); c.rgb = mix(c.rgb, d.rgb, d.a * (1.0 - uLowOnly));
  if (uLowOnly < 0.5 && uFade < 1.0) c.rgb = mix(lo.rgb, c.rgb, uFade);
  if (uPatchK > 0.0) { vec4 p = texture(uPatch, W / uPatchS); vec3 s = vec3(sl(c.r, p.r), sl(c.g, p.g), sl(c.b, p.b)); c.rgb = mix(c.rgb, s, p.a * uPatchK); }
  if (uDetK > 0.0 || uGrassK > 0.0) c.rgb = mix(c.rgb, detail(c.rgb, W), 1.0 - d.a * (1.0 - uLowOnly));   // (not under the marks of battle; the terrain pack's maps)
  if (uWater > 0.5 && uLowOnly < 0.5) c.rgb = water(c.rgb, W);
  o = vec4(c.rgb, 1.0); o1 = vec4(vN * 0.5 + 0.5, 0.0, 1.0);   // (o1: the normals' layer; the ground's from the hills (stage 5): flat ground (0, 0) is lit as 2D)
}`;
  function init() {
    // Stage 5: the WebGL canvas is on the page, under the 2D one (#game), the size of the screen: the frame is drawn
    // into it (R.present) instead of being copied into the 2D view, which keeps only the HUD bits, the shroud and the
    // placement grid (on a transparent view and screen).
    cv = document.createElement('canvas'); cv.id = 'gl';
    cv.style.cssText = 'position:fixed;left:0;top:var(--ts);display:none;pointer-events:none';
    const game = document.getElementById('game'); if (game && game.parentNode) game.parentNode.insertBefore(cv, game);
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) { failed = true; return false; }
    // What the GPU was handed since the last frame report (report.js noteFrame takes and empties it): the iPhone froze
    // 3-4 s a few times at the start of a battle with the game's own code taking ~3 ms, so the stall is in the
    // graphics process; these say which kind of work came just before it. tx/txMB: textures made and their size,
    // up/upMB: uploads, pg: programs linked, fb: framebuffers and renderbuffers made, bl: blend states first used.
    R.ev = { tx: 0, txMB: 0, up: 0, upMB: 0, pg: 0, fb: 0, bl: 0 };
    try {
      const ev = R.ev, MB = 1 / 1048576, blSeen = new Set();
      const size = (a) => { const s = a[a.length - 1]; return s && (s.width || s.videoWidth) ? (s.width || s.videoWidth) * (s.height || s.videoHeight) * 4 : s && s.byteLength ? s.byteLength : 0; };
      const wrap = (k, f) => { const o = gl[k].bind(gl); gl[k] = function () { try { f(arguments); } catch (_) {} return o.apply(null, arguments); }; };
      wrap('texStorage2D', (a) => { ev.tx++; ev.txMB += a[3] * a[4] * 4 * MB; });
      wrap('texImage2D', (a) => { ev.up++; ev.upMB += (a.length >= 9 ? a[3] * a[4] * 4 : size(a)) * MB; });
      wrap('texSubImage2D', (a) => { ev.up++; ev.upMB += (a.length >= 9 ? a[4] * a[5] * 4 : size(a)) * MB; });
      wrap('linkProgram', () => { ev.pg++; });
      wrap('createFramebuffer', () => { ev.fb++; });
      wrap('renderbufferStorage', () => { ev.fb++; });
      wrap('blendFunc', (a) => { const k = a[0] + ':' + a[1]; if (!blSeen.has(k)) { blSeen.add(k); ev.bl++; } });
      wrap('blendFuncSeparate', (a) => { const k = a.join(':'); if (!blSeen.has(k)) { blSeen.add(k); ev.bl++; } });
    } catch (_) {}
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); R.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 160); } catch (_) {}
    cv.addEventListener('webglcontextrestored', () => note('context restored'));
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); failed = true; unlive(); note('context lost'); lose('context lost'); });   // (handled: the 2D way carries on)
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    P = gl.createProgram(); gl.attachShader(P, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(P, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
    gl.useProgram(P);
    loc = {};
    for (const n of ['uCam', 'uSize', 'uT', 'uD', 'uLow', 'uPatch', 'uT0', 'uTile', 'uWorld', 'uLowOnly', 'uPatchK', 'uPatchS', 'uPv', 'uPvOn', 'uPvS', 'uFade', 'uRes', 'uQ', 'uS0', 'uSS',
      'uWa', 'uWb', 'uWater', 'uWm', 'uWet', 'uRain', 'uTime', 'uSnowy', 'uDet', 'uDetK', 'uDetSnow', 'uGrassT', 'uDirtT', 'uRockyT', 'uCellT', 'uDryT', 'uGRockT', 'uSandT', 'uWaterT', 'uTimeG', 'uGrassK', 'uV6', 'uV7', 'uV8', 'uV11']) loc[n] = gl.getUniformLocation(P, n);
    for (const n of ['aP', 'aD', 'aW', 'aN']) loc[n] = gl.getAttribLocation(P, n);
    gl.uniform1i(loc.uT, 0); gl.uniform1i(loc.uD, 1); gl.uniform1i(loc.uLow, 2); gl.uniform1i(loc.uPatch, 3); gl.uniform1i(loc.uPv, 4); gl.uniform1i(loc.uWa, 5); gl.uniform1i(loc.uWb, 6); gl.uniform1i(loc.uDet, 7); gl.uniform1i(loc.uGrassT, 8); gl.uniform1i(loc.uDirtT, 9); gl.uniform1i(loc.uRockyT, 10); gl.uniform1i(loc.uCellT, 11); gl.uniform1i(loc.uDryT, 12); gl.uniform1i(loc.uGRockT, 13); gl.uniform1i(loc.uSandT, 14); gl.uniform1i(loc.uWaterT, 15);
    R.buf = gl.createBuffer(); R.ibuf = gl.createBuffer();
    R.none = texFrom(null);
    return true;
  }
  function linSampler() {
    if (!R.linS) { R.linS = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(R.linS, k, gl.LINEAR); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    return R.linS;
  }
  function texFrom(src, repeat) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, repeat ? gl.LINEAR : gl.NEAREST);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  }
  // Per battle: tile textures (k -> { t: the tile object uploaded, ver, g, d }), each tile's mesh, the stand-in.
  let S = null;
  const GHOST_FREE = !/[?&]ghostfree=0\b/.test(location.search);
  function state() {
    if (!S || S.G !== G || S.ground !== G.ground) {
      if (S) { for (const e of S.tex.values()) { gl.deleteTexture(e.g); if (e.d) gl.deleteTexture(e.d); } if (S.low) gl.deleteTexture(S.low); if (S.pv) gl.deleteTexture(S.pv); for (const m of S.mesh.values()) { gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); }
        // (the land past the edge, edgeGhosts: two buffers a piece, and the patch texture: made again for each battle, so the old
        // ones go too; they used to stay, about 77 buffers more a battle on City. ?ghostfree=0: the old way)
        if (GHOST_FREE) { if (S.ghosts) for (const h of S.ghosts) { gl.deleteBuffer(h.vb); gl.deleteBuffer(h.ib); } if (S.patch) gl.deleteTexture(S.patch); } }
      if (S) { const old = S.res; if (old && old.state !== 'off') { old.state = 'off'; resFree(old); } }
      S = { G, ground: G.ground, tex: new Map(), mesh: new Map(), low: null, lowSrc: null, patch: null, pv: null, pvN: 0, pvAt: 0, pvSrc: null, frame: 0 };
      try { resStart(); } catch (err) { S.res = { state: 'off' }; note('resident off: ' + (err && err.message)); }
    }
    return S;
  }
  // The mesh of one tile: (X, Y) on the view plane lifted by the raised ground, depth, world (x, y); and its triangles.
  // Depth of a point of the view plane's ground (and of the pictures, listDepth): -1 near the camera to 1 far. DPAD world px
  // of room on each side, so the land drawn past the map's edge (edgeGhosts, ui.js) fits in front of the far plane.
  const DPAD = 384;
  const gDepth = (x, y) => 1 - 2 * (x * VIEW.s + y * VIEW.c + DPAD) / (2 * WORLD + 2 * DPAD);
  R.depthFar = -DPAD;   // (listDepth of this: the far plane, behind all the ground)
  // The land past the map's edge (owner, 2026-12-03: the edge should look like the landscape carries on, not a fence of
  // trees): the ground's own tiles mirrored across each edge and corner, EDGE_STRIP world px deep, so grass, sand, roads
  // and water run on past the edge and a river meeting it continues (reflected). Only the picture: the map, pathing and
  // the camera are unchanged. The raised ground eases to flat on the way out. Each piece covers the part of one tile
  // it mirrors (the shader reads that tile at the mirrored spot, aW); meshes made once a battle.
  const EDGE_STRIP = 8 * 24;
  R.edgeStrip = EDGE_STRIP;
  function edgeGhosts(A) {
    if (S.ghostFor === G && S.ghosts) return S.ghosts;
    if (S.ghosts) for (const g of S.ghosts) { gl.deleteBuffer(g.vb); gl.deleteBuffer(g.ib); }
    const out = [], W = WORLD, Dw = Math.min(EDGE_STRIP, W);
    const mir = (v, m) => (m < 0 ? -v : m > 0 ? 2 * W - v : v);
    const lift = (x, y) => (typeof gLift === 'function' ? gLift(x, y, true) : 0);
    for (const mx of [-1, 0, 1]) for (const my of [-1, 0, 1]) {
      if (!mx && !my) continue;
      const xr = mx < 0 ? [0, Dw] : mx > 0 ? [W - Dw, W] : [0, W], yr = my < 0 ? [0, Dw] : my > 0 ? [W - Dw, W] : [0, W];
      for (let k = 0; k < A.n * A.n; k++) {   // (every tile it touches: A.tilesIn gives only the ones on screen)
        const [tx, ty] = A.at(k), a = Math.max(xr[0], tx), b = Math.min(xr[1], tx + A.T, W), c = Math.max(yr[0], ty), d = Math.min(yr[1], ty + A.T, W);
        if (b <= a || d <= c) continue;
        const N = Math.max(1, Math.ceil((b - a) / GL_STEP)), M = Math.max(1, Math.ceil((d - c) / GL_STEP)), v = new Float32Array((N + 1) * (M + 1) * 7);
        let o = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
          const x = a + (b - a) * i / N, y = c + (d - c) * j / M, gx = mir(x, mx), gy = mir(y, my);
          const out2 = Math.hypot(Math.max(0, -gx, gx - W), Math.max(0, -gy, gy - W)), t = Math.min(1, out2 / Dw), f = 1 - t * t * (3 - 2 * t);
          const [X, Y] = toView(gx, gy), L = lift(x, y) * f;
          v[o++] = X; v[o++] = Y - L; v[o++] = gDepth(gx, gy); v[o++] = x; v[o++] = y; v[o++] = 0; v[o++] = 0;
          x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y - L); y1 = Math.max(y1, Y);
        }
        const ix = new Uint16Array(N * M * 6); o = 0;
        for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i, q = p + 1, r = p + N + 1, w = r + 1; ix[o++] = p; ix[o++] = q; ix[o++] = r; ix[o++] = q; ix[o++] = w; ix[o++] = r; }
        const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
        const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
        out.push({ k, vb, ib, n: ix.length, box: [x0, y0, x1, y1] });
      }
    }
    S.ghostFor = G; S.ghosts = out;
    return out;
  }
  // Draws the pieces of edgeGhosts that show (P in use, its uniforms set by R.ground): each tile bound as R.ground binds it.
  function drawGhosts(A, R6, vx, vy, VW, VH, now) {
    if (typeof EDGE_GHOSTS !== 'undefined' && !EDGE_GHOSTS) return;
    R.ghostDrawn = 0;
    if (!edgeShows(vx, vy, VW, VH)) return;
    for (const g of edgeGhosts(A)) {
      const [a, b, c, d] = g.box;
      if (c < vx - 8 || a > vx + VW + 8 || d < vy - 8 || b > vy + VH + 8) continue;
      const k = g.k;
      if (R6) {
        const [x0, y0] = A.at(k), i = Math.floor(y0 / R6.SH) * R6.per + Math.floor(x0 / R6.SH), dm = R6.dims[i], ov = R6.over.get(k);
        gl.uniform2f(loc.uT0, x0, y0); gl.uniform2f(loc.uS0, dm[0], dm[1]); gl.uniform2f(loc.uSS, dm[2], dm[3]);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ov ? ov.t : R.none);
      } else {
        const t = A.tile(k), [x0, y0] = A.at(k);
        let e = S.tex.get(k);
        if (t && (!e || e.ver !== t.ver)) e = upload(k, t, A);
        gl.uniform2f(loc.uT0, x0, y0); gl.uniform1f(loc.uLowOnly, e ? 0 : 1); gl.uniform1f(loc.uFade, 1);
        gl.uniform1f(loc.uPvOn, S.pv && S.pvShown && S.pvShown[k] ? 1 : 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e ? e.g : R.none);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, e && e.d ? e.d : R.none);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib);
      gl.vertexAttribPointer(loc.aP, 2, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(loc.aD, 1, gl.FLOAT, false, 28, 8); gl.vertexAttribPointer(loc.aW, 2, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(loc.aN, 2, gl.FLOAT, false, 28, 20);
      gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); R.ghostDrawn++;
    }
  }
  // Whether the view (view-plane box) reaches past the map's edge: its corners against the map's diamond on the view plane.
  function edgeShows(vx, vy, VW, VH) {
    for (const [X, Y] of [[vx, vy], [vx + VW, vy], [vx, vy + VH], [vx + VW, vy + VH]]) {
      const [x, y] = typeof fromView === 'function' ? fromView(X, Y) : [0, 0];
      if (x < 0 || y < 0 || x > WORLD || y > WORLD) return true;
    }
    return false;
  }
  function meshOf(k, A) {
    let m = S.mesh.get(k);
    if (m) return m;
    const [x0, y0] = A.at(k), T = A.T, N = Math.ceil(Math.min(T, WORLD - x0) / GL_STEP), M = Math.ceil(Math.min(T, WORLD - y0) / GL_STEP);
    const v = new Float32Array((N + 1) * (M + 1) * 7), D = 2 * WORLD, E = GL_STEP / 2, lift = (x, y) => (typeof gLift === 'function' ? gLift(x, y, true) : 0);
    let o = 0;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const x = Math.min(x0 + i * GL_STEP, WORLD, x0 + T), y = Math.min(y0 + j * GL_STEP, WORLD, y0 + T), L = typeof gLift === 'function' ? gLift(x, y, true) : 0, [X, Y] = toView(x, y);
      v[o++] = X; v[o++] = Y - L; v[o++] = gDepth(x, y); v[o++] = x; v[o++] = y;
      // (stage 5) The surface's direction from the drawn height (view px up; world units of height: / VK), turned with the
      // view as the pictures' normal maps are (x right, y toward the camera): x and y kept, the shader works out z.
      const hx = (lift(x + E, y) - lift(x - E, y)) / (2 * E * VK), hy = (lift(x, y + E) - lift(x, y - E)) / (2 * E * VK), nl = Math.hypot(hx, hy, 1);
      const nx = -hx / nl, ny = -hy / nl;
      v[o++] = nx * VIEW.c - ny * VIEW.s; v[o++] = nx * VIEW.s + ny * VIEW.c;
    }
    const ix = new Uint16Array(N * M * 6);
    o = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; ix[o++] = a; ix[o++] = b; ix[o++] = c; ix[o++] = b; ix[o++] = d; ix[o++] = c; }
    // Each tile's mesh in buffers of its own, uploaded once (2026.11.20.5): re-sending every tile's mesh every frame
    // (bufferData STREAM_DRAW, tens a frame) grew the page's memory about 6 MB a second; on a tester's RTX 5080 at 115
    // frames a second the Windows app's page crashed some 40 s into each battle.
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    m = { vb, ib, n: ix.length };
    S.mesh.set(k, m);
    return m;
  }
  function upload(k, t, A) {
    let e = S.tex.get(k);
    if (e && e.t === t && e.ver === t.ver && !!e.d === !!t.d) { e.used = S.frame; return e; }
    if (!e) {
      if (S.tex.size >= (GROUND_ROOMY ? Math.max(TEX_MAX, A.n * A.n) : Math.round(TEX_MAX / ((G.ground.K || 1) ** 2)))) {   // the least recently drawn let go (a phone with HD ground: a quarter as many, each four times the size; a computer keeps every tile)
        let old = null; for (const [kk, x] of S.tex) if (!old || x.used < old[1].used) old = [kk, x];
        gl.deleteTexture(old[1].g); if (old[1].d) gl.deleteTexture(old[1].d); S.tex.delete(old[0]);
      }
      e = { g: texFrom(t.g), d: t.d ? texFrom(t.d) : null, born: 0 };
      S.tex.set(k, e);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, e.g); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.g);
      if (t.d) { if (!e.d) e.d = texFrom(t.d); else { gl.bindTexture(gl.TEXTURE_2D, e.d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.d); } }
    }
    e.t = t; e.ver = t.ver; e.used = S.frame;
    return e;
  }
  // The rain's water (look.js flowTick: rainS.flow) as two small textures, a cell a texel (R: depth / 2, G: how much runs,
  // log scale, BA: which way), the step before and the last one, mixed by how far the next step has come (uWm), so the water
  // changes smoothly between steps. R.waterOn: drawn this frame (look.js then leaves out its 2D puddles and runnels).
  let WT = null;
  function waterBind() {
    const Fw = typeof flowForGl === 'function' ? flowForGl() : null;
    R.waterOn = !!Fw;
    gl.uniform1f(loc.uWater, Fw ? 1 : 0);
    if (!Fw) return;
    const { F, S } = Fw, n = MAP;
    if (!WT || WT.n !== n || WT.F !== F) {
      if (WT) { gl.deleteTexture(WT.a); gl.deleteTexture(WT.b); }
      const mkT = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
      WT = { n, F, a: mkT(), b: mkT(), ver: -1, at: 0, px: new Uint8Array(n * n * 4) };
    }
    gl.activeTexture(gl.TEXTURE5);
    if (WT.ver !== F.ver) {   // a new step: the last becomes the one before, this one goes in
      const t = WT.a; WT.a = WT.b; WT.b = t;
      const px = WT.px, W = F.W, Q = F.Q, qx = F.qx, qy = F.qy;
      for (let c = 0, o = 0; c < n * n; c++, o += 4) {
        const l = Math.hypot(qx[c], qy[c]) || 1;
        px[o] = Math.min(255, W[c] * 127.5); px[o + 1] = Math.max(0, Math.min(255, (Math.log10(Q[c] + 1e-6) + 2.6) / 1.6 * 255));   // (0.0025 a second: none; 0.1: full)
        px[o + 2] = (qx[c] / l * 0.5 + 0.5) * 255; px[o + 3] = (qy[c] / l * 0.5 + 0.5) * 255;
      }
      gl.bindTexture(gl.TEXTURE_2D, WT.b); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (WT.ver < 0) { gl.bindTexture(gl.TEXTURE_2D, WT.a); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      WT.ver = F.ver; WT.at = G.t;
    }
    gl.bindTexture(gl.TEXTURE_2D, WT.a); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, WT.b);
    gl.uniform1f(loc.uWm, Math.max(0, Math.min(1, (G.t - WT.at) / F.dt)));
    gl.uniform1f(loc.uWet, S.wet); gl.uniform1f(loc.uRain, S.L); gl.uniform1f(loc.uTime, G.t % 1000); gl.uniform1f(loc.uSnowy, 0);
  }
  // The hills' hollows and crests in the light pass (uHollow: strength, 0 off; uHollowR: how far apart, view px). ?hollow=k
  const HOLLOW = { k: +(new URLSearchParams(location.search).get('hollow') || 0),   // (off: the owner's reference picture, 2026-11-28; ?hollow=3.5 to see it)
    r: +(new URLSearchParams(location.search).get('hollowr') || 16) };
  // The photo detail (FS detail()): four 256 px layers stacked in one picture, loaded once, mipmapped and repeating;
  // strength 0 until it is in (and with ?det=0).
  const DET = R.det = { k: +(new URLSearchParams(location.search).get('det') || 0.75), grass: !/[?&]grass=0\b/.test(location.search) };
  function detBind() {
    if (!DET.t) {
      DET.t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, DET.t);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
      if (DET.k > 0 && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')   // (fetched like the baked files: not from file://, where it would taint the canvas)
        fetch('textures/ground-detail.webp').then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.img = im; }).catch(() => {});
    }
    if (DET.img && !DET.up) {
      DET.up = true; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, DET.t);
      try { gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, DET.img.width, DET.img.width, DET.img.height / DET.img.width, 0, gl.RGBA, gl.UNSIGNED_BYTE, DET.img); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
      catch (err) { DET.k = 0; note('detail off: ' + (err && err.message)); }
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, DET.t);
    // the owner's painted grass (detail() above): not on winter or fen maps; ?grass=0 for the painted ground's own
    if (!DET.gt) {
      DET.gt = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 64, 255]));
      if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
        fetch(texUrl('grass-pic')).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.gImg = im; }).catch(() => {});
      DET.dt = gl.createTexture(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, DET.dt);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([157, 130, 63, 255]));
      if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
        fetch(texUrl('dirt-pic')).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.dImg = im; }).catch(() => {});
    }
    if (DET.dImg && !DET.dUp) {
      DET.dUp = true; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, DET.dt);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, DET.dImg); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);   // (the owner's seamless dirt, 2026-11-29)
    }
    gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, DET.dt);
    // the owner's rocky ground (textures/rocky-pic.webp) and the map of loose rock cells it goes on
    if (!DET.rt) {
      DET.rt = gl.createTexture(); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, DET.rt);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([113, 99, 65, 255]));
      if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
        fetch(texUrl('rocky-pic')).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.rImg = im; }).catch(() => {});
    }
    if (DET.rImg && !DET.rUp) {
      DET.rUp = true; gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, DET.rt);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, DET.rImg); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, DET.rt);
    const ck = G && G.terr ? G.mapId + ':' + NCELLS + ':' + G.terr.length + ':' + (typeof tpackV8For === 'function' && tpackV8For(G.mapId)) : '';
    if (DET.ck !== ck) {
      DET.ck = ck; if (!DET.ct) DET.ct = gl.createTexture();
      const px = new Uint8Array(NCELLS * 4);
      if (G && G.terr) for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 3 && !(G.cliff && G.cliff[c])) {   // (the cell, and a skirt of rubble round it on open ground)
        const x = c % MAP, y = (c / MAP) | 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const X = x + i, Y = y + j, k = Y * MAP + X; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP || G.terr[k] >= 4) continue;
          const v = i || j ? (Math.max(Math.abs(i), Math.abs(j)) === 1 ? 170 : 0) : 255;   // (V2: a narrower rubble skirt: less brown) if (v > px[k * 4]) { px[k * 4] = v; px[k * 4 + 3] = 255; }
        }
      }
      gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, DET.ct);
      if (G && G.terr && typeof tpackV8For === 'function' && tpackV8For(G.mapId)) {   // (V8: green, the cells a track runs through and their
        // neighbours (fading); blue, the ramps: sloping cells that are not crags. Unused channels, so no new texture)
        for (const line of G.road || []) for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], b = line[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6) || 1;
          for (let k = 0; k <= n; k++) {
            const x = (a.x + (b.x - a.x) * k / n) / CELL, y = (a.y + (b.y - a.y) * k / n) / CELL;
            for (let j = -2; j <= 2; j++) for (let i2 = -2; i2 <= 2; i2++) {
              const X = Math.floor(x) + i2, Y = Math.floor(y) + j; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP) continue;
              const d = Math.hypot(X + 0.5 - x, Y + 0.5 - y), v = Math.round(255 * Math.max(0, Math.min(1, (1.9 - d) / 1.1)));
              const q = (Y * MAP + X) * 4; if (v > px[q + 1]) { px[q + 1] = v; px[q + 3] = 255; }
            }
          }
        }
        // The market uses the same earth texture as the lanes. Mark the whole
        // square as track so sloping cells do not blend worn grass back over it.
        const map = MAPS[validMap(G.mapId)];
        if (map.packedSquare) {
          const [x0, y0, x1, y1] = map.square;
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px[(y * MAP + x) * 4 + 1] = 255;
        }
        if (typeof tpackV8P3 === 'function' && tpackV8P3(G.mapId) && G.cliff) {   // (Phase 3, alpha: 2-5 cells from a crag, not next to it)
          const dmin = new Uint8Array(NCELLS).fill(9);
          for (let c = 0; c < NCELLS; c++) if (G.cliff[c]) { const x = c % MAP, y = (c / MAP) | 0; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP) continue; const k = Y * MAP + X, d = Math.max(Math.abs(i), Math.abs(j)); if (d < dmin[k]) dmin[k] = d; } }
          for (let c = 0; c < NCELLS; c++) px[c * 4 + 3] = G.terr[c] < 4 && !G.cliff[c] ? (dmin[c] === 2 ? 200 : dmin[c] >= 3 && dmin[c] <= 5 ? 255 : 0) : 0;
        }
        if (G.hgt) for (let y = 1; y < MAP - 1; y++) for (let x = 1; x < MAP - 1; x++) {
          const c = y * MAP + x; if (G.terr[c] >= 4 || G.cliff && (G.cliff[c] || G.cliff[c + 1] || G.cliff[c - 1] || G.cliff[c + MAP] || G.cliff[c - MAP])) continue;   // (not by a crag: the jump is not a ramp)
          const sl = Math.max(Math.abs(G.hgt[c + 1] - G.hgt[c - 1]), Math.abs(G.hgt[c + MAP] - G.hgt[c - MAP]));
          const v = Math.round(255 * Math.max(0, Math.min(1, (sl - 1.5) / 4))); if (v) { px[c * 4 + 2] = v; px[c * 4 + 3] = 255; }
        }
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MAP, MAP, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, DET.ct);
    // more of the owner's ground textures (2026-11-29): dry grass, grass with stones, sand, water; each seamless, repeating
    if (!DET.more) {
      DET.more = [['drygrass-pic', 12, [150, 140, 60]], ['grassrock-pic', 13, [110, 110, 50]], ['sand-pic', 14, [180, 130, 70]], ['water-pic', 15, [20, 50, 80]]].map(([f, u, c0]) => {
        const e = { u, t: gl.createTexture(), img: null, up: false };
        gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, e.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...c0, 255]));
        if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
          fetch(texUrl(f)).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) e.img = im; }).catch(() => {});
        return e;
      });
    }
    for (const e of DET.more) {
      gl.activeTexture(gl.TEXTURE0 + e.u); gl.bindTexture(gl.TEXTURE_2D, e.t);
      if (e.img && !e.up) {
        e.up = true;
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, e.img); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      }
    }
    gl.uniform1f(loc.uTimeG, G ? G.t % 10000 : 0);
    if (DET.gImg && !DET.gUp) {
      DET.gUp = true; gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, DET.gImg); gl.generateMipmap(gl.TEXTURE_2D); }
      catch (err) { DET.grass = false; note('grass off: ' + (err && err.message)); }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
    const themed = typeof G !== 'undefined' && G && typeof mapTheme === 'function' && (mapTheme(G.mapId) === 'snow' || mapTheme(G.mapId) === 'marsh');
    gl.uniform1f(loc.uGrassK, DET.gUp && DET.grass && !themed ? 1 : 0);
    {   // (V8 Phase 1, Copper Bluffs: the grass and earth textures filtered anisotropically: the ground is seen squashed 2:1 and
      // turned, so a plain mipmap blurs it across)
      const v8 = typeof G !== 'undefined' && G && typeof tpackV8For === 'function' && tpackV8For(G.mapId);
      gl.uniform1f(loc.uV8, v8 ? 1 : 0);
      const AN = DET.anExt === undefined ? (DET.anExt = gl.getExtension('EXT_texture_filter_anisotropic')) : DET.anExt;
      const anQ = /[?&]aniso=(\d+)/.exec(location.search), want = v8 && AN ? Math.max(1, Math.min(anQ ? +anQ[1] : 8, gl.getParameter(AN.MAX_TEXTURE_MAX_ANISOTROPY_EXT))) : 1;   // (?aniso=N to try another level; 1 for none)
      const ver = want + ':' + (DET.more ? DET.more.filter((e) => e.up).length : 0) + ':' + !!DET.gUp + ':' + !!DET.dUp;
      if (AN && DET.anVer !== ver) {
        DET.anVer = ver;
        for (const [u, t] of [[8, DET.gt], [9, DET.dt], ...(DET.more || []).filter((e) => e.u !== 15).map((e) => [e.u, e.t])]) if (t) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameterf(gl.TEXTURE_2D, AN.TEXTURE_MAX_ANISOTROPY_EXT, want); }
        gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
      }
    }
    gl.uniform1f(loc.uV11, typeof G !== 'undefined' && G && typeof tpackV11P3 === 'function' && tpackV11P3(G.mapId) ? 1 : 0);   // (V11 Phase 3: the grass's grade)
    gl.uniform1f(loc.uV7, typeof G !== 'undefined' && G && typeof tpackV7For === 'function' && tpackV7For(G.mapId) ? 1 : 0);   // (V7: low growth kept through the grass texture)
    gl.uniform1f(loc.uV6, typeof G !== 'undefined' && G && typeof tpackV6For === 'function' && tpackV6For(G.mapId) ? (DET.w6 ? 3 : tpackV6P2(G.mapId) ? 2 : 1) : 0);   // (3: the supplied water tile, already the target's slate: not graded again)   // (V6: slate water; 2: Phase 2)
    {   // (V6 Phase 2: the supplied water tile, on a map with the V6 package, in the water texture's own slot (15); the usual one back elsewhere)
      const want = typeof G !== 'undefined' && G && typeof tpackV6ArtFor === 'function' && tpackV6ArtFor(G.mapId) && tpackV6Has('water'), we = DET.more && DET.more[3];
      if (we && !!want !== !!DET.w6) {
        gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, we.t);
        try {
          if (want) { const W6 = TPACK_V6.water; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, W6.w, W6.h, 0, gl.RGB, gl.UNSIGNED_BYTE, tpackDec(W6.b64)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
          else if (we.img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, we.img);
          gl.generateMipmap(gl.TEXTURE_2D);
        } catch (_) {}
        DET.w6 = !!want;
      }
    }
    {   // (V8 Phase 2: the supplied ground tiles on Copper Bluffs, in slots that are there already: the grass in the grass slot (8),
      // the worn grass in the dry-grass slot (12), the track earth in the stony-grass slot (13). The dirt slot (9) is left as it
      // is, as every bare earth on the map (the shores too) is drawn with it. Fetched only for the map; the usual ones put back
      // elsewhere. uV8 2 once they are in.)
      const want = typeof G !== 'undefined' && G && typeof tpackV8P2 === 'function' && tpackV8P2(G.mapId);
      if (want && !DET.v8img && !DET.v8load && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function') {
        DET.v8load = true;
        Promise.all(['grass', 'worn', 'road'].map((f) => fetch('textures/v8/' + f + '.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error(f)))).then((b) => createImageBitmap(b))))
          .then((ims) => { DET.v8img = ims; }).catch(() => {});
      }
      const on = !!(want && DET.v8img), olds = [DET.gImg, DET.more && DET.more[0].img, DET.more && DET.more[1].img];
      if (on !== !!DET.v8on && DET.gUp && DET.more && (on || olds.every(Boolean))) {
        const T = [[8, DET.gt], [12, DET.more[0].t], [13, DET.more[1].t]];
        T.forEach(([u, t], i) => {
          gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
          try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, on ? DET.v8img[i] : olds[i]); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
        });
        DET.v8on = on;
      }
      if (DET.v8on) gl.uniform1f(loc.uV8, typeof tpackV8P3 === 'function' && tpackV8P3(G.mapId) ? 3 : 2);   // (3: Phase 3's finish)
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.uniform1f(loc.uDetK, DET.up ? DET.k : 0); gl.uniform1f(loc.uDetSnow, typeof snowy === 'function' && snowy() ? 1 : 0);
  }
  // Draws the ground of world box (sx, sy, sw, sh) into the 2D view canvas v (VW x VH, top left (vx, vy) on the view
  // plane). False when WebGL cannot: the caller draws it the 2D way.
  R.ground = (v, vx, vy, VW, VH, sx, sy, sw, sh) => {
    R.viewX = vx; R.viewY = vy;   // (the view's top left this frame: R.keep moves kept drawings by the camera's pan)
    R.lit = false; R.waterOn = false;   // (set again by listEnd when this frame's light pass ran; by waterBind when the water is drawn)
    if (typeof FRAME_RS !== 'undefined') { FRAME_RS = 1; FRAME_ART = 1; }   // (the 2D way, unless WebGL draws this frame)
    if (failed || R.paused || !G || !G.ground || !G.ground.gl) return false;   // (paused: tools draw a frame the 2D way to compare)
    try {
      if (!gl && !init()) return false;
      try { gpuBegin(); } catch (_) { tq = false; }
      state(); S.frame++; R.frames++;
      if (rsG !== G) { rsG = G; RS = R.rs = RS0; R.rsDown = null; fSlow = 0; }   // (a new battle resets to the starting scale)
      // Pictures with a texture of their own (spriteTex) let it go once not drawn for TEX_IDLE ms. The game drops and
      // makes again tree blocks, crags and the like to save memory; their textures were kept for ever (a phone's 3 v 3
      // battle ran out of memory after some 17 minutes, 2026-11-21). One drawn again later is simply uploaded again.
      const tNow = performance.now();
      if (R.frames % 60 === 0) for (const [img, e] of texOf) if (tNow - e.used > TEX_IDLE) { gl.deleteTexture(e.t); texOf.delete(img); }
      if (atlWipe && atl && atl.length) { atlWipe = false; let a = 0; for (let i = 1; i < atl.length; i++) if (atl[i].born < atl[a].born) a = i; emptyAtlas(atl[a]); }
      const A = G.ground.gl;
      try { resTick(A); } catch (err) { resOff(S.res, 'tick: ' + (err && err.message)); }
      const R6 = S.res && S.res.state === 'ready' ? S.res : null;
      // Choose the scale before drawing the ground. Changing it in listEnd would discard this frame's ground and depth.
      liteTick(tNow); frameTick(tNow);
      FW = VW; FH = VH;   // (the frame's size: the view's)
      sceneFb(VW * RS, VH * RS);   // (stage 4: into the scene's framebuffer, colour and normals; the light pass draws it into the canvas)
      if (typeof FRAME_RS !== 'undefined') { FRAME_RS = RS; FRAME_ART = motionSampling ? 1 : RS; }
      gl.viewport(0, 0, VW * RS, VH * RS); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(P);
      if (RS > 1 && !motionSampling) { const ls = linSampler(); gl.bindSampler(0, ls); gl.bindSampler(1, ls); }   // (HD: the ground's tiles sampled smoothly, not in blocks; unbound after R.ground)
      gl.uniform2f(loc.uCam, vx, vy); gl.uniform2f(loc.uSize, VW, VH); gl.uniform1f(loc.uTile, A.T); gl.uniform1f(loc.uWorld, WORLD);
      waterBind();
      // (this private build: the textured ground (detail(): photo detail, the owner's grass, earth and water tiles, V6-V11) on the
      // terrain pack's maps only (Copper Bluffs); every other map draws its painted ground as before, nothing fetched for it)
      if (typeof tpackMap === 'function' && tpackMap(G.mapId)) detBind();
      else for (const n of ['uDetK', 'uGrassK', 'uV6', 'uV7', 'uV8', 'uV11']) gl.uniform1f(loc[n], 0);
      // The stand-in (a pixel a cell) for tiles not painted yet; the look's soft patches.
      const low = A.low();
      if (S.lowSrc !== low) { if (S.low) gl.deleteTexture(S.low); S.low = texFrom(low); S.lowSrc = low; gl.bindTexture(gl.TEXTURE_2D, S.low); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, S.low);
      const pk = typeof LOOK !== 'undefined' && LOOK.ground && typeof patchPic !== 'undefined' && patchPic && typeof lookPatchTile !== 'function' ? 1 : 0;   // (look.js lookPatchTile: the patches are painted into the tiles now)
      if (pk && !S.patch) S.patch = texFrom(patchPic, true);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, pk ? S.patch : R.none);
      gl.uniform1f(loc.uPatchK, pk); gl.uniform1f(loc.uPatchS, pk ? patchPic.width * 12 : 1);
      // The preview as the stand-in (art.js makeGround: a quarter size, filled in as the workers paint it or from the
      // baked file): uploaded again when more of it is done, at most twice a second (it is a few MB), and once complete.
      const pv = A.preview && A.preview(), pvN = pv ? A.pvN() : 0, now = performance.now();
      gl.activeTexture(gl.TEXTURE4);   // (texFrom binds to the active unit: not the ones bound above)
      if (pv && pvN !== S.pvN && (pvN === A.n * A.n || now - S.pvAt > 500 || !S.pv)) {
        if (!S.pv || S.pvSrc !== pv) {
          if (S.pv) gl.deleteTexture(S.pv);
          S.pv = texFrom(pv); S.pvSrc = pv;
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          S.pvShown = new Uint8Array(A.n * A.n);
        } else { gl.bindTexture(gl.TEXTURE_2D, S.pv); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pv); }
        for (let k = 0; k < A.n * A.n; k++) if (A.pvHas(k)) S.pvShown[k] = 1;   // (the preview's tiles in this upload)
        S.pvN = pvN; S.pvAt = now;
      }
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, S.pv || R.none);
      gl.uniform1f(loc.uPvS, pv ? pv.width * A.PV : 1);
      gl.enableVertexAttribArray(loc.aP); gl.enableVertexAttribArray(loc.aD); gl.enableVertexAttribArray(loc.aW); gl.enableVertexAttribArray(loc.aN);
      gl.uniform1f(loc.uRes, R6 ? 1 : 0); gl.uniform1f(loc.uQ, motionSampling ? RS : 1);
      if (R6) {   // (stage 6: every tile from the compressed sheets, with its overlay of marks)
        gl.uniform1f(loc.uLowOnly, 0); gl.uniform1f(loc.uFade, 1); gl.uniform1f(loc.uPvOn, 0);
        for (const k of A.tilesIn(sx, sy, sw, sh)) {
          const m = meshOf(k, A), [x0, y0] = A.at(k), i = Math.floor(y0 / R6.SH) * R6.per + Math.floor(x0 / R6.SH), d = R6.dims[i], ov = R6.over.get(k);
          gl.uniform2f(loc.uT0, x0, y0); gl.uniform2f(loc.uS0, d[0], d[1]); gl.uniform2f(loc.uSS, d[2], d[3]);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ov ? ov.t : R.none);
          gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
          gl.vertexAttribPointer(loc.aP, 2, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(loc.aD, 1, gl.FLOAT, false, 28, 8); gl.vertexAttribPointer(loc.aW, 2, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(loc.aN, 2, gl.FLOAT, false, 28, 20);
          gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
        }
        drawGhosts(A, R6, vx, vy, VW, VH, now);   // the land past the map's edge
        return true;
      }
      let up = 0;
      R.gPop = 0;   // (tiles on screen this frame still a stand-in or fading in: tests)
      for (const k of A.tilesIn(sx, sy, sw, sh)) {
        const t = A.tile(k), m = meshOf(k, A), [x0, y0] = A.at(k);
        let e = null;
        if (t && (up < 6 || S.tex.has(k))) {   // (a few new uploads a frame)
          const had = S.tex.get(k); e = upload(k, t, A);
          if (!had || had.ver !== t.ver) up++;
          if (!had && S.frame > 2) e.born = now;   // (new on screen: fades in over the stand-in; not the first frames, behind the card)
        }
        // How far in: from this upload, or from art.js finishing the tile where a stand-in was on screen.
        let fade = 1;
        if (e) {
          const a = e.born ? (now - e.born) / A.fade : 1, b = t.born ? (now - t.born) / A.fade : 1;
          fade = Math.max(0, Math.min(1, a, b));
          if (a >= 1) e.born = 0;
        }
        if (!e || fade < 1) R.gPop++;
        gl.uniform2f(loc.uT0, x0, y0); gl.uniform1f(loc.uLowOnly, e ? 0 : 1); gl.uniform1f(loc.uFade, fade);
        gl.uniform1f(loc.uPvOn, S.pv && S.pvShown && S.pvShown[k] ? 1 : 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e ? e.g : R.none);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, e && e.d ? e.d : R.none);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
        gl.vertexAttribPointer(loc.aP, 2, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(loc.aD, 1, gl.FLOAT, false, 28, 8); gl.vertexAttribPointer(loc.aW, 2, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(loc.aN, 2, gl.FLOAT, false, 28, 20);
        gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      }
      drawGhosts(A, null, vx, vy, VW, VH, now);   // the land past the map's edge
      // Tiles painted just off screen are uploaded ahead (with what is left of this frame's few), so scrolling finds them
      // on the GPU instead of fading them in at the edge.
      if (up < 6) {
        const T = A.T;
        for (const k of A.tilesIn(sx - T, sy - T, sw + 2 * T, sh + 2 * T)) {
          if (up >= 6) break;
          const t = A.tile(k);
          if (t && !S.tex.has(k)) { upload(k, t, A); up++; }
        }
      }
      // A computer (GROUND_ROOMY) keeps every tile on the GPU: the painted ones not uploaded yet go up in the background, two a
      // frame, so a radar jump finds the whole ground there (owner, HD ground on Frostlight: "ground detail popping in").
      if (GROUND_ROOMY && S.tex.size < A.n * A.n) {
        const N = A.n * A.n;
        for (let i = 0, put = 0; i < N && put < 2; i++) {
          const k = S.fill = ((S.fill || 0) + 1) % N, t = A.tile(k);
          if (t && !S.tex.has(k)) { upload(k, t, A); put++; }
        }
      }
      return true;   // (kept in the GL canvas: listBegin records what is drawn over it, listEnd puts the frame into v once)
    } catch (err) { failed = true; lose('ground: ' + (err && err.message)); console.warn('WebGL ground off:', err); note('ground off: ' + (err && err.message)); return false; }
  };
  if (RS0 > 1) {   // (HD: the ground's smooth sampler let go, so the pictures drawn next on those units keep their own)
    const ground0 = R.ground;
    R.ground = (...a) => { const r = ground0(...a); if (gl && R.linS) { try { gl.bindSampler(0, null); gl.bindSampler(1, null); } catch (_) {} } return r; };
  }
  // ---- Stage 6: the whole ground on the GPU, compressed (phones; owner, 2026-11-21: "I don't want any loading in while
  // jumping") ---------------------------------------------------------------------------------------------------------
  // A battle on a baked map loads every ground sheet while the Loading card is up, compresses it to ETC2 (etcEncode, in
  // workers: about a quarter of the memory, read directly by the GPU) and keeps it for the whole battle, so no ground ever
  // loads in. art.js's tiles, sheets and preview are then let go (G.ground.release). The marks of battle (scorches,
  // craters, wrecks, bodies) are drawn into overlays, one RGBA texture per 256 px tile that has some, over the
  // compressed ground; once a tile has had no new mark for RES_FOLD_IDLE ms (or more than RES_OVER_MAX are open) its overlay is folded into the compressed
  // ground (drawn together, read back, compressed again, put in place) and let go, so the marks' memory does not grow
  // with the battle. Phones only (not GROUND_ROOMY); ?gl=resident on any device, ?gl=noresident off. Anything failing
  // turns it off for the battle and the ground is drawn as before. The compressed sheets are baked (tools/bake-etc.js,
  // grounds/<map>/<i>.etc, manifest `etc`), so a phone only loads them; without a current bake it compresses them itself
  // and keeps them in the browser's cache (RES_CACHE), so a later battle on the same map loads them at once.
  // Computers (GROUND_ROOMY) keep the sheets as they are (RGBA: Frostlight's whole ground ~110 MB of graphics memory, nothing
  // to compress, folds drawn straight into the sheet): their 140-tile limit (TEX_MAX) was thrashing fully zoomed out on a
  // 2560 px screen (~170 tiles in view: owner, 2026-11-21, "22 fps and tons of pop in" on an RTX 5080).
  const RES = !/[?&]gl=noresident\b/.test(q);
  const RES_RGBA = (typeof GROUND_ROOMY !== 'undefined' && GROUND_ROOMY) || /[?&]gl=rgba\b/.test(q);
  const RES_FOLD_IDLE = 2000, RES_OVER_MAX = 32, RES_FOLDS = 2, RES_CACHE = 'rh-etc-1';
  let etcExt, resPool = null, PM = null, PF = null, locM = null, locF = null, resQuad = null;
  // ETC1-style blocks (valid ETC2 RGB8): rgba pixels (w x h, multiples of 4) to 8-byte blocks, row by row. For each
  // block both splits (left|right, top/bottom), the halves' average colours as bases (differential when they are close,
  // else individual), and for each half the best of the modifier tables near its spread. About 37 dB on the ground.
  function etcEncode(px, w, h) {
    const TB = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
    const out = new Uint8Array((w >> 2) * (h >> 2) * 8);
    const R = new Int32Array(16), Gc = new Int32Array(16), B = new Int32Array(16);
    // best table and indices for pixels idx (8 of them) around base colour (r, g, b): [err, table, indices(8)]
    const MODS = new Int32Array(32); for (let t = 0; t < 8; t++) { MODS[t * 4] = TB[t][0]; MODS[t * 4 + 1] = TB[t][1]; MODS[t * 4 + 2] = -TB[t][0]; MODS[t * 4 + 3] = -TB[t][1]; }
    const sub = (idx, r, g, b, res) => {
      let best = 1e18, bt = 0;
      const tmp = res.tmp;
      // Only the tables near the spread of the pixels round the base (the large step closest to the furthest pixel).
      let sp = 0; for (let q = 0; q < 8; q++) { const p = idx[q], l = Math.abs((R[p] - r) * 2 + (Gc[p] - g) * 4 + (B[p] - b)) / 7; if (l > sp) sp = l; }
      let tc = 0; while (tc < 7 && TB[tc][1] < sp) tc++;
      const t0 = tc > 0 ? tc - 1 : 0, t1 = tc < 7 ? tc + 1 : 7;
      for (let t = t0; t <= t1; t++) {
        let err = 0;
        for (let q = 0; q < 8; q++) {
          const p = idx[q], pr = R[p], pg = Gc[p], pb = B[p]; let be = 1e9, bi = 0;
          for (let i = 0; i < 4; i++) {
            const d = MODS[t * 4 + i];
            let vr = r + d, vg = g + d, vb = b + d;
            vr = vr < 0 ? 0 : vr > 255 ? 255 : vr; vg = vg < 0 ? 0 : vg > 255 ? 255 : vg; vb = vb < 0 ? 0 : vb > 255 ? 255 : vb;
            const dr = vr - pr, dg = vg - pg, db = vb - pb, e = dr * dr * 2 + dg * dg * 4 + db * db;
            if (e < be) { be = e; bi = i; }
          }
          err += be; tmp[q] = bi; if (err >= best) break;
        }
        if (err < best) { best = err; bt = t; res.idx.set(tmp); }
      }
      res.err = best; res.t = bt; return best;
    };
    const SUBS = [[new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]), new Uint8Array([8, 9, 10, 11, 12, 13, 14, 15])], [new Uint8Array([0, 1, 4, 5, 8, 9, 12, 13]), new Uint8Array([2, 3, 6, 7, 10, 11, 14, 15])]];   // p = x*4 + y: flip 0 left|right, flip 1 top/bottom
    const ra = { idx: new Uint8Array(8), tmp: new Uint8Array(8), err: 0, t: 0 }, rb = { idx: new Uint8Array(8), tmp: new Uint8Array(8), err: 0, t: 0 };
    const bytes = new Uint8Array(8), A0 = new Float64Array(3), A1 = new Float64Array(3), Q0 = new Int32Array(3), Q1 = new Int32Array(3), C0 = new Int32Array(3), C1 = new Int32Array(3);
    const avg = (idx, A) => { let r = 0, g = 0, b = 0; for (let q = 0; q < 8; q++) { const p = idx[q]; r += R[p]; g += Gc[p]; b += B[p]; } A[0] = r / 8; A[1] = g / 8; A[2] = b / 8; };
    let o = 0;
    for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
      for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { const i = ((by + y) * w + bx + x) * 4, p = x * 4 + y; R[p] = px[i]; Gc[p] = px[i + 1]; B[p] = px[i + 2]; }
      let bestErr = 1e18;
      for (let flip = 0; flip < 2; flip++) {
        const s0 = SUBS[flip][0], s1 = SUBS[flip][1];
        avg(s0, A0); avg(s1, A1);
        let ok = true;
        for (let i = 0; i < 3; i++) { Q0[i] = Math.round(A0[i] * 31 / 255); Q1[i] = Math.round(A1[i] * 31 / 255); const d = Q1[i] - Q0[i]; if (d < -4 || d > 3) ok = false; }
        const diff = ok ? 1 : 0;
        if (diff) for (let i = 0; i < 3; i++) { C0[i] = (Q0[i] << 3) | (Q0[i] >> 2); C1[i] = (Q1[i] << 3) | (Q1[i] >> 2); }
        else for (let i = 0; i < 3; i++) { Q0[i] = Math.round(A0[i] * 15 / 255); Q1[i] = Math.round(A1[i] * 15 / 255); C0[i] = Q0[i] * 17; C1[i] = Q1[i] * 17; }
        const err = sub(s0, C0[0], C0[1], C0[2], ra) + (bestErr < 1e18 ? 0 : 0) + sub(s1, C1[0], C1[1], C1[2], rb);
        if (err < bestErr) {
          bestErr = err;
          for (let i = 0; i < 3; i++) bytes[i] = diff ? (Q0[i] << 3) | ((Q1[i] - Q0[i]) & 7) : (Q0[i] << 4) | Q1[i];
          bytes[3] = (ra.t << 5) | (rb.t << 2) | (diff << 1) | flip;
          let msb = 0, lsb = 0;
          for (let q = 0; q < 8; q++) { let p = s0[q], v = ra.idx[q]; if (v & 2) msb |= 1 << p; if (v & 1) lsb |= 1 << p; p = s1[q]; v = rb.idx[q]; if (v & 2) msb |= 1 << p; if (v & 1) lsb |= 1 << p; }
          bytes[4] = msb >> 8; bytes[5] = msb & 255; bytes[6] = lsb >> 8; bytes[7] = lsb & 255;
        }
      }
      out.set(bytes, o); o += 8;
    }
    return out;
  }
  function resWorkers() {
    if (resPool) return resPool;
    const src = etcEncode.toString() + '\nonmessage = (e) => { const d = etcEncode(new Uint8Array(e.data.px), e.data.w, e.data.h); postMessage({ id: e.data.id, d }, [d.buffer]); };';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    resPool = { ws: [], jobs: new Map(), id: 0, next: 0 };
    for (let i = 0; i < n; i++) {
      const w = new Worker(url);
      w.onmessage = (e) => { const j = resPool.jobs.get(e.data.id); resPool.jobs.delete(e.data.id); if (j) j[0](e.data.d); };
      w.onerror = (e) => { for (const j of resPool.jobs.values()) j[1](new Error('etc worker: ' + (e.message || 'failed'))); resPool.jobs.clear(); };
      resPool.ws.push(w);
    }
    return resPool;
  }
  const etcAsync = (px, w, h) => new Promise((ok, no) => { const P = resWorkers(), id = ++P.id; P.jobs.set(id, [ok, no]); P.ws[P.next++ % P.ws.length].postMessage({ id, px: px.buffer, w, h }, [px.buffer]); });
  function resFree(R6) {
    if (!R6 || !gl) return;
    for (const t of R6.sheets || []) if (t) gl.deleteTexture(t);
    for (const ov of (R6.over || new Map()).values()) { gl.deleteTexture(ov.t); gl.deleteFramebuffer(ov.f); }
    if (R6.mtex) gl.deleteTexture(R6.mtex);
    if (R6.ftex) { gl.deleteTexture(R6.ftex); gl.deleteFramebuffer(R6.ffb); }
    R6.sheets = []; R6.over = new Map(); R6.mtex = null; R6.ftex = null;
  }
  function resOff(R6, why) {
    if (R6.state === 'off') return;
    R6.state = 'off'; resFree(R6);
    if (R6.g && R6.g.ground) R6.g.ground.resident = false;
    note('resident off: ' + why);
  }
  function resStart() {
    const src = G.ground.src;
    S.res = { state: 'off' };
    if (!RES || !src || typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') return;
    if (etcExt === undefined) etcExt = gl.getExtension('WEBGL_compressed_texture_etc') || null;
    const rgba = RES_RGBA;
    if (!etcExt && !rgba) return;
    // A baked HD ground (grounds-hd/, Copper Bluffs: src.k 2 pixels per world pixel) stays in art.js's tiles, which read it at
    // its own k. The resident sheets below take a sheet as 1 pixel per world pixel: on a 2x sheet they drew its top-left
    // quarter at twice the size, so the river and its banks showed in the wrong places (water under the bases, the bridge
    // on dry grass, the crags out of place; 2026.12.12.1 on computers with HD graphics). The source branch (18d672b) also
    // keeps a computer's HD ground in tiles; its 2x resident path for phones was not brought over.
    if ((src.k || 1) > 1) return;
    const per = src.per, SH = src.SH, total = per * per, g = G, id = validMap(G.mapId);
    const R6 = S.res = { state: 'building', rgba, g, per, SH, total, done: 0, sheets: new Array(total), dims: new Array(total), over: new Map(), markAt: 0, redo: [], folding: 0, lastFold: 0, t0: performance.now() };
    const key = (i) => new URL('etc/' + id + '/' + i + '.etc' + src.q, location.href).href;
    let cache = null;
    const one = async (i) => {
      const sx = (i % per) * SH, sy = Math.floor(i / per) * SH, w = Math.min(SH, WORLD - sx), h = Math.min(SH, WORLD - sy), w4 = (w + 3) & ~3, h4 = (h + 3) & ~3;
      let data = null;
      // Baked (tools/bake-etc.js): the sheet already compressed, so the phone need not do it (20-30 s on every core on the
      // large maps: the owner's iPhone got hot and was killed, 2026-11-29). Else this phone's cache, else compressed here.
      if (src.etc && !rgba) try { const r = await fetch(src.dir + i + '.etc' + src.q); if (r.ok) data = new Uint8Array(await r.arrayBuffer()); } catch (_) {}
      if (!data && cache && !rgba) try { const r = await cache.match(key(i)); if (r) data = new Uint8Array(await r.arrayBuffer()); } catch (_) {}
      if (!data || data.length !== (w4 >> 2) * (h4 >> 2) * 8) {
        const r = await fetch(src.dir + i + '.webp' + src.q);
        if (!r.ok) throw new Error('sheet ' + i + ' ' + r.status);
        const bmp = await createImageBitmap(await r.blob());
        if (R6.state !== 'building') return;
        const c = mkCanvas(w4, h4), x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
        if (w4 > w) x.drawImage(c, w - 1, 0, 1, h, w, 0, w4 - w, h);   // (the edge carried on to whole blocks)
        if (h4 > h) x.drawImage(c, 0, h - 1, w4, 1, 0, h, w4, h4 - h);
        if (!src.dressed && typeof lookDressRegion === 'function' && LOOK.dress && G === g) lookDressRegion(x, sx, sy, w, h);
        if (rgba) {   // (computers: the sheet as it is)
          if (R6.state !== 'building' || failed || !gl) return;
          const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w4, h4);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); c.width = c.height = 0;
          R6.sheets[i] = t; R6.dims[i] = [sx, sy, w4, h4]; R6.done++;
          return;
        }
        const px = x.getImageData(0, 0, w4, h4).data; c.width = c.height = 0;
        data = await etcAsync(new Uint8Array(px.buffer), w4, h4);
        if (cache) try { await cache.put(key(i), new Response(data.slice())); } catch (_) {}
      }
      if (R6.state !== 'building' || failed || !gl) return;
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.compressedTexImage2D(gl.TEXTURE_2D, 0, etcExt.COMPRESSED_RGB8_ETC2, w4, h4, 0, data);
      R6.sheets[i] = t; R6.dims[i] = [sx, sy, w4, h4]; R6.done++;
    };
    (async () => {
      if (!rgba && !src.etc) resWorkers();   // (baked: workers only if a mark is folded in later, etcAsync)
      try { if (src.dressed && typeof caches !== 'undefined') cache = await caches.open(RES_CACHE); } catch (_) { cache = null; }
      let next = 0;
      const lane = async () => { while (next < total && R6.state === 'building') await one(next++); };
      await Promise.all(Array.from({ length: rgba ? 4 : src.etc ? 2 : resPool.ws.length + 1 }, lane));   // (baked: 2 at a time, to leave the battle's connection room)
      if (R6.state === 'building') { R6.state = 'marks'; R6.ms = Math.round(performance.now() - R6.t0); note('resident ' + R6.ms + ' ms'); }
    })().catch((e) => resOff(R6, (e && e.message) || String(e)));
  }
  // The small programs: a picture laid into an overlay (premultiplied: the overlay is too), and a tile's compressed
  // ground with its overlay drawn together (to fold it in).
  function resPrograms() {
    if (PM) return;
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    const link = (vs, fs, u) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'aQ'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const l = {}; for (const n of u) l[n] = gl.getUniformLocation(p, n); return [p, l]; };
    [PM, locM] = link(`#version 300 es
in vec2 aQ; uniform vec4 uR; uniform vec2 uUV; uniform float uT; out vec2 vUV;
void main() { gl_Position = vec4((uR.xy + aQ * uR.zw) / uT * 2.0 - 1.0, 0.0, 1.0); vUV = aQ * uUV; }`, `#version 300 es
precision mediump float; in vec2 vUV; uniform sampler2D uM; out vec4 o; void main() { o = texture(uM, vUV); }`, ['uR', 'uUV', 'uT', 'uM']);
    [PF, locF] = link(`#version 300 es
in vec2 aQ; void main() { gl_Position = vec4(aQ * 2.0 - 1.0, 0.0, 1.0); }`, `#version 300 es
precision mediump float; uniform sampler2D uB, uO; uniform ivec2 uOff; out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 b = texelFetch(uB, p + uOff, 0), v = texelFetch(uO, p, 0); o = vec4(b.rgb * (1.0 - v.a) + v.rgb, 1.0); }`, ['uB', 'uO', 'uOff']);
    resQuad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, resQuad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  }
  function resOverlay(R6, k, T) {
    let ov = R6.over.get(k);
    if (ov) return ov;
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, T, T);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, T, T); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    ov = { t, f, last: 0, marks: [] }; R6.over.set(k, ov);
    return ov;
  }
  // Mark i drawn into the overlays of the tiles it reaches (only tile `only`, when one is given: after a fold).
  function resMark(R6, A, i, only) {
    const m = G.marks[i];
    if (!m) return;
    const T = A.T, bx = Math.floor(m[3]), by = Math.floor(m[4]), w = Math.ceil(m[5]) - bx + 1, h = Math.ceil(m[6]) - by + 1;
    const tx0 = Math.max(0, Math.floor(bx / T)), ty0 = Math.max(0, Math.floor(by / T)), tx1 = Math.min(A.n - 1, Math.floor((bx + w - 1) / T)), ty1 = Math.min(A.n - 1, Math.floor((by + h - 1) / T));
    if (tx1 < tx0 || ty1 < ty0) return;
    const c = G.ground.markCanvas(m);
    if (!R6.mtex) { R6.mtex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.mtex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.mtex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const now = performance.now();
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const k = ty * A.n + tx;
      if (only !== undefined && k !== only) continue;
      const ov = resOverlay(R6, k, T);
      gl.useProgram(PM); gl.bindFramebuffer(gl.FRAMEBUFFER, ov.f); gl.viewport(0, 0, T, T);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.mtex); gl.uniform1i(locM.uM, 0);
      gl.uniform4f(locM.uR, bx - tx * T, by - ty * T, w, h); gl.uniform2f(locM.uUV, w / c.width, h / c.height); gl.uniform1f(locM.uT, T);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ov.last = now; ov.marks.push(i);
    }
  }
  // Tile k's overlay folded into the compressed ground: drawn together, read back, compressed (a worker), put in place.
  function resFold(R6, A, k, ov) {
    const T = A.T, [x0, y0] = A.at(k), i = Math.floor(y0 / R6.SH) * R6.per + Math.floor(x0 / R6.SH), d = R6.dims[i];
    const w4 = (Math.min(T, WORLD - x0) + 3) & ~3, h4 = (Math.min(T, WORLD - y0) + 3) & ~3;
    if (!R6.ftex) {
      R6.ftex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.ftex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, T, T);
      R6.ffb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, R6.ffb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R6.ftex, 0);
    }
    gl.useProgram(PF); gl.bindFramebuffer(gl.FRAMEBUFFER, R6.ffb); gl.viewport(0, 0, w4, h4); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]); gl.uniform1i(locF.uB, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ov.t); gl.uniform1i(locF.uO, 1);
    gl.uniform2i(locF.uOff, x0 - d[0], y0 - d[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (R6.rgba) {   // (computers: copied straight into the sheet, at once)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0 - d[0], y0 - d[1], 0, 0, w4, h4);
      gl.deleteTexture(ov.t); gl.deleteFramebuffer(ov.f); R6.over.delete(k); R6.folds = (R6.folds || 0) + 1;
      return;
    }
    const px = new Uint8Array(w4 * h4 * 4); gl.readPixels(0, 0, w4, h4, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const snap = ov.marks.length;
    R6.folding++; ov.folding = true;
    etcAsync(px, w4, h4).then((data) => {
      R6.folding--; ov.folding = false; R6.folds = (R6.folds || 0) + 1;
      if ((R6.state !== 'ready' && R6.state !== 'marks') || failed || !gl || R6.over.get(k) !== ov) return;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]);
      gl.compressedTexSubImage2D(gl.TEXTURE_2D, 0, x0 - d[0], y0 - d[1], w4, h4, etcExt.COMPRESSED_RGB8_ETC2, data);
      const rest = ov.marks.slice(snap);
      gl.deleteTexture(ov.t); gl.deleteFramebuffer(ov.f); R6.over.delete(k);
      for (const j of rest) R6.redo.push([j, k]);   // (marks that came while it was being folded: drawn again)
    }).catch((e) => resOff(R6, 'fold: ' + ((e && e.message) || e)));
  }
  // Once a frame (from R.ground, before the scene): new marks into the overlays, and a fold now and then.
  function resTick(A) {
    const R6 = S.res;
    if (!R6 || (R6.state !== 'marks' && R6.state !== 'ready')) return;
    resPrograms();
    const t0 = performance.now(), budget = R6.state === 'marks' ? 40 : 4;
    // The marks already made (a continued battle can have thousands): gathered per tile, and each tile's drawn into its
    // overlay and folded in at once, a few tiles at a time, behind the Loading card (not hundreds of overlays at once).
    if (R6.state === 'marks' && !R6.backlog) {
      const T = A.T, by = new Map();
      for (let i = 0; i < G.marks.length; i++) {
        const m = G.marks[i]; if (!m) continue;
        const bx = Math.floor(m[3]), bY = Math.floor(m[4]), x1 = Math.ceil(m[5]), y1 = Math.ceil(m[6]);
        for (let ty = Math.max(0, Math.floor(bY / T)); ty <= Math.min(A.n - 1, Math.floor(y1 / T)); ty++) for (let tx = Math.max(0, Math.floor(bx / T)); tx <= Math.min(A.n - 1, Math.floor(x1 / T)); tx++) {
          const k = ty * A.n + tx; let l = by.get(k); if (!l) by.set(k, l = []); l.push(i);
        }
      }
      R6.backlog = [...by]; R6.markAt = G.marks.length;
    }
    const work = R6.redo.length || R6.markAt < G.marks.length || (R6.backlog && R6.backlog.length) || (R6.folding < RES_FOLDS && (R6.rgba || t0 - R6.lastFold > 100) && R6.over.size);
    if (!work) { if (R6.state === 'marks' && !R6.folding) resReady(R6); return; }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindBuffer(gl.ARRAY_BUFFER, resQuad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    while (R6.backlog && R6.backlog.length && R6.folding < 3 && performance.now() - t0 < budget) {
      const [k, l] = R6.backlog.shift();
      for (const i of l) resMark(R6, A, i, k);
      const ov = R6.over.get(k); if (ov) { gl.disable(gl.BLEND); resFold(R6, A, k, ov); gl.enable(gl.BLEND); gl.useProgram(PM); gl.bindBuffer(gl.ARRAY_BUFFER, resQuad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
    }
    while (R6.redo.length && performance.now() - t0 < budget) { const [j, k] = R6.redo.shift(); resMark(R6, A, j, k); }
    while (R6.markAt < G.marks.length && performance.now() - t0 < budget) resMark(R6, A, R6.markAt++);
    // A fold every 100 ms at most, two at a time: the overlay touched longest ago, once it has been quiet RES_FOLD_IDLE ms,
    // or at once while there are more than RES_OVER_MAX (a big battle marking the ground everywhere).
    for (let f = 0; f < (R6.rgba ? 4 : 1) && R6.folding < RES_FOLDS && (R6.rgba || t0 - R6.lastFold > 100); f++) {
      let pick = null;
      for (const [k, ov] of R6.over) if (!ov.folding && (!pick || ov.last < pick[1].last)) pick = [k, ov];
      if (!pick || !(t0 - pick[1].last > RES_FOLD_IDLE || R6.over.size > RES_OVER_MAX)) break;
      R6.lastFold = t0; resFold(R6, A, pick[0], pick[1]);
      gl.enable(gl.BLEND);
    }
    gl.disable(gl.BLEND); gl.disableVertexAttribArray(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (R6.state === 'marks' && R6.markAt >= G.marks.length && !R6.redo.length && !(R6.backlog && R6.backlog.length) && !R6.folding) resReady(R6);
  }
  function resReady(R6) {
    R6.state = 'ready';
    for (const e of S.tex.values()) { gl.deleteTexture(e.g); if (e.d) gl.deleteTexture(e.d); }
    S.tex.clear();
    if (S.pv) { gl.deleteTexture(S.pv); S.pv = null; S.pvSrc = null; }
    G.ground.release();
  }
  // For ui.js: 'building' (the Loading card waits for it), 'ready' (art.js's tiles are not wanted), or null (as before).
  R.resident = () => {
    const R6 = S && S.G === G && G && S.ground === G.ground ? S.res : null;
    if (failed || R.paused) { if (G && G.ground && G.ground.resident) G.ground.resident = false; return null; }   // (the 2D way: art.js's tiles again)
    if (!R6) return RES && G && G.ground && G.ground.src && R.on ? 'building' : null;
    if (R6.state === 'ready' && !G.ground.resident) G.ground.release();   // (back from the 2D way: its tiles let go again)
    return R6.state === 'ready' ? 'ready' : R6.state === 'building' || R6.state === 'marks' ? 'building' : null;
  };
  R.resProgress = () => { const R6 = S && S.res; return R6 && R6.total ? (R6.done + (R6.state === 'ready' ? 1 : 0)) / (R6.total + 1) : 0; };
  R.resStats = () => { const R6 = S && S.res; return R6 ? { state: R6.state, done: R6.done, total: R6.total, ms: R6.ms, over: R6.over ? R6.over.size : 0, folds: R6.folds || 0, marks: R6.markAt } : null; };
  // ---- Stage 2: the sorted list's pictures (units, structures, trees, cliffs, walls, houses, props...) ------------------
  // listBegin(v) gives a stand-in for the view canvas: its drawImage calls are recorded as quads (worked out exactly as
  // art.js uprightCtx draws them: an upright picture at its rounded anchor, anything else through the transform), and
  // everything else it is asked to draw (pixels, lines, text) goes to a 2D layer of the same size. listDepth(d) sets the
  // depth (a viewDepth) of what follows, set before each thing in the list from its sort key plus a margin so its own
  // lower edge is not cut by the ground just in front of it. listEnd(v) draws the quads in order over the ground (tested
  // against its depth, not writing their own: the list's order decides between them), then puts them and the layer into v.
  const VS2 = `#version 300 es
in vec2 aP; in vec2 aUV; in float aD; in float aA; in vec3 aC; uniform vec2 uSize; out vec2 vUV; out float vA; out vec3 vC;
void main() { vec2 s = aP / uSize * 2.0 - 1.0; gl_Position = vec4(s.x, -s.y, aD, 1.0); vUV = aUV; vA = aA; vC = aC; }`;
  // (round 8, R.opt.inst) Each quad one instance of 17 floats (its 4 corners, its picture's corners, depth, alpha, colour), its
  // corner picked by aK (0 to 3, a buffer of its own): the same triangles (0 1 2, 1 3 2) and the same values at each corner as
  // VS2 gets, from under half the data written and uploaded a frame (36 floats a quad there).
  const VS2I = `#version 300 es
in float aK; in vec4 aQ0; in vec4 aQ1; in vec4 aR; in vec2 aDA; in vec3 aC; uniform vec2 uSize; out vec2 vUV; out float vA; out vec3 vC;
void main() { int k = int(aK + 0.5); vec2 p = k == 0 ? aQ0.xy : k == 1 ? aQ0.zw : k == 2 ? aQ1.xy : aQ1.zw;
  vUV = vec2((k & 1) == 1 ? aR.z : aR.x, k >= 2 ? aR.w : aR.y);
  vec2 s = p / uSize * 2.0 - 1.0; gl_Position = vec4(s.x, -s.y, aDA.x, 1.0); vA = aDA.y; vC = aC; }`;
  const FS2 = `#version 300 es
precision mediump float; in highp vec2 vUV; in float vA; in vec3 vC; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;
uniform sampler2D uTex, uNrm; uniform float uShowN, uHasN, uOver;
uniform vec4 uU; uniform float uUEdge, uProbe; uniform vec3 uTeamC[8];
bool mag(vec4 t) { return t.a > 0.99 && t.r > 0.99 && t.g < 0.01 && t.b > 0.99; }   // (?gl=ringprobe's stand-in neighbour)
// (vUV highp: an atlas is 2048 texels a side, past what mediump, 16-bit on iPhones, can address exactly)
void main() {
  vec4 c = texture(uTex, vUV), nn = texture(uNrm, vUV);
  highp vec2 tsz = vec2(textureSize(uTex, 0)), tx = vUV * tsz, fw = fwidth(tx);   // (outside any branch: derivatives)
  bool has = uHasN > 0.5 && nn.a > 0.5;   // (alpha 0 in the normal atlas: no normal map there)
  if (uShowN > 0.5) { vec3 n = has ? nn.rgb : vec3(0.25); c = vec4(n * c.a, c.a); }   // (?gl=normals: the normal maps)
  vec3 k = vC;
  if (vC.r < 0.0) {   // a unit's own picture (art.js UNITVIS): vC.g its team's index, vC.b flags: 1 edge, 2 sharp, 4 no colour work
    k = vec3(1.0);
    int fl = int(vC.b + 0.5);
    vec3 tc = uTeamC[int(vC.g + 0.5)];
    bool leak = mag(c), leakS = false, leakE = false;
    if ((fl & 2) != 0) {   // enlarged or fractionally placed sprite: sharp bilinear with a one-pixel blend between texels
      highp vec2 sc = max(vec2(1.0), 1.0 / max(fw, vec2(1e-4))), p = tx - 0.5, f = clamp((fract(p) - 0.5) * sc + 0.5, 0.0, 1.0);
      ivec2 i0 = ivec2(floor(p));
      vec4 t0 = texelFetch(uTex, i0, 0), t1 = texelFetch(uTex, i0 + ivec2(1, 0), 0), t2 = texelFetch(uTex, i0 + ivec2(0, 1), 0), t3 = texelFetch(uTex, i0 + ivec2(1, 1), 0);
      leakS = mag(t0) || mag(t1) || mag(t2) || mag(t3);
      c = mix(mix(t0, t1, f.x), mix(t2, t3, f.x), f.y);
    }
    if ((fl & 4) != 0) {}
    else if (c.a < 0.02) {   // outside it: the edge, where a pixel beside is solid (the quad is one texel bigger all round)
      if ((fl & 1) != 0 && uUEdge > 0.0) {
        vec2 t = 1.0 / tsz;
        vec4 e0 = texture(uTex, vUV + vec2(t.x, 0.0)), e1 = texture(uTex, vUV - vec2(t.x, 0.0)), e2 = texture(uTex, vUV + vec2(0.0, t.y)), e3 = texture(uTex, vUV - vec2(0.0, t.y));
        leakE = mag(e0) || mag(e1) || mag(e2) || mag(e3);
        float n = max(max(e0.a, e1.a), max(e2.a, e3.a));
        float e = step(0.5, n) * uUEdge; c = vec4(tc * e, e); has = false;
      }
    } else {   // uU: x lift (1: none), y team colour's saturation, z team colour's brightness
      vec3 p = c.rgb / c.a; float l = dot(p, vec3(0.299, 0.587, 0.114)); vec3 ch = p - l, th = tc - dot(tc, vec3(0.299, 0.587, 0.114));
      float w = smoothstep(0.6, 0.92, dot(ch, th) / max(1e-4, length(ch) * length(th))) * smoothstep(0.025, 0.1, length(ch));   // (how much this pixel is the team's colour)
      p = l + ch * (1.0 + uU.y * w); p *= 1.0 + uU.z * w;
      p = clamp(p, 0.0, 1.0); p = p * uU.x / (1.0 + (uU.x - 1.0) * p);   // (darks and middles up by about uU.x, whites stay white: the detail kept)
      c.rgb = p * c.a;
    }
    if (uProbe > 0.5) { o = leak || leakS || leakE ? vec4(leak ? 1.0 : 0.0, leakS ? 1.0 : 0.0, leakE ? 1.0 : 0.0, 1.0) : vec4(0.0, 0.0, 0.0, c.a); o1 = vec4(0.0); return; }   // (?gl=ringprobe: red, green, blue = the own, sharp or edge reads hit the stand-in)
  }
  o = vec4(c.rgb * k, c.a) * vA;   // (vC: a solid rectangle's colour on the white pixel; 1 for pictures)
  // Stage 4: the normals' layer (premultiplied like the colour; rgb 0: no normal, lit flat). Only pictures laid over
  // what is under them write it; added, multiplied and screened ones leave it as it is.
  o1 = uOver > 0.5 ? vec4(has ? nn.rgb : vec3(0.0), 1.0) * (c.a * vA) : vec4(0.0);
}`;
  let P2 = null, loc2 = null, P2i = null, loc2i = null, loc2o = null, kbuf = null, kix = null, baseInst = null, layer = null, lctx = null, rec = null, depth = 0, texOf = new Map(), vbuf2 = null;
  function init2() {
    const mk = (t, src) => { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    P2 = gl.createProgram(); gl.attachShader(P2, mk(gl.VERTEX_SHADER, VS2)); gl.attachShader(P2, mk(gl.FRAGMENT_SHADER, FS2)); gl.linkProgram(P2);
    if (!gl.getProgramParameter(P2, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P2));
    loc2 = {}; for (const n of ['uSize', 'uTex', 'uNrm', 'uShowN', 'uHasN', 'uOver', 'uU', 'uUEdge', 'uTeamC', 'uProbe']) loc2[n] = gl.getUniformLocation(P2, n); for (const n of ['aP', 'aUV', 'aD', 'aA', 'aC']) loc2[n] = gl.getAttribLocation(P2, n);
    vbuf2 = gl.createBuffer();
    loc2o = loc2;
    try {   // (round 8, R.opt.inst: the same fragment shader with the quads as instances, VS2I)
      P2i = gl.createProgram(); gl.attachShader(P2i, mk(gl.VERTEX_SHADER, VS2I)); gl.attachShader(P2i, mk(gl.FRAGMENT_SHADER, FS2)); gl.linkProgram(P2i);
      if (!gl.getProgramParameter(P2i, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P2i));
      loc2i = { inst: true }; for (const n of ['uSize', 'uTex', 'uNrm', 'uShowN', 'uHasN', 'uOver', 'uU', 'uUEdge', 'uTeamC', 'uProbe']) loc2i[n] = gl.getUniformLocation(P2i, n); for (const n of ['aK', 'aQ0', 'aQ1', 'aR', 'aDA', 'aC']) loc2i[n] = gl.getAttribLocation(P2i, n);
      kbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, kbuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 2, 3]), gl.STATIC_DRAW);
      kix = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kix); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 1, 3, 2]), gl.STATIC_DRAW);
      baseInst = gl.getExtension('WEBGL_draw_instanced_base_vertex_base_instance');
    } catch (err) { P2i = null; loc2i = null; note('instanced quads off: ' + (err && err.message)); }
    layer = mkCanvas(64, 64); lctx = uprightCtx(layer.getContext('2d'));
  }
  // The program for the quads: P2, or (R.opt.inst) P2i; loc2 is then its locations, set before its uniforms are.
  function useP2() { const i = R.opt.inst && P2i; gl.useProgram(i ? P2i : P2); loc2 = i ? loc2i : loc2o; }
  function spriteTex(img) {
    let e = texOf.get(img);
    const w = img.width, h = img.height;
    if (e) e.used = performance.now();
    if (e && e.w === w && e.h === h && e.ver === img._ver) return e.t;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const t = e ? e.t : gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    texOf.set(img, { t, w, h, ver: img._ver, used: performance.now() });   // (_ver: a picture that changes, drawn again into its texture when it has)
    return t;
  }
  // ---- Stage 2b: atlases and normal maps -----------------------------------------------------------------------
  // Pictures up to PIC_MAX px a side are packed into ATL_N textures of ATL px (shelf by shelf, uploaded into place with
  // texSubImage2D); when all are full, the least recently drawn one is emptied. Each atlas has a twin of the same layout
  // for normal maps: a picture's normal map (red, green: its surface's direction turned with the view; blue: height) is
  // worked out from its voxel model (nrmPic, the same projection as voxel.js renderVox) when first drawn, at most NRM_MS
  // ms a frame, and put at the same spot. Larger pictures keep a texture of their own (spriteTex).
  const ATL = 2048, ATL_N = typeof GROUND_ROOMY !== 'undefined' && !GROUND_ROOMY ? 2 : 3, PIC_MAX = 400, NRM_MS = 3, TEX_IDLE = 10000;   // (phones: 2 pages, 33.5 MB less: owner, 2026-11-21)
  const SHOW_N = /[?&]gl=normals\b/.test(q);
  let atl = null, nrmSpend = 0, atlWipe = false;
  const whiteAt = new WeakMap();   // texture -> the uv of its white pixel (atlases): coloured shapes drawn from it join the pictures' runs
  const place = new WeakMap();
  function atlasFor(img) {
    if (img.width > PIC_MAX || img.height > PIC_MAX || img._own) return null;   // (_own: changes often or is stretched smooth: a texture of its own)
    if (!atl) atl = [];
    let e = R.opt.aref ? img._ae : place.get(img);   // (aref: the place kept on the picture too, read without a WeakMap: once per quad)
    if (e && atl[e.a] && atl[e.a].gen === e.gen && e.w === img.width && e.h === img.height) { atl[e.a].used = S.frame; return e; }
    const w = img.width, h = img.height;
    let a = atl.findIndex((A) => A && fits(A, w, h));
    if (a < 0 && atl.length < ATL_N) { a = atl.length; atl.push(newAtlas()); }
    if (a < 0) {   // all full: empty the one drawn least lately (its pictures go in again as they are drawn)
      a = 0; for (let i = 1; i < atl.length; i++) if (atl[i].used < atl[a].used) a = i;
      // (all in use this very frame: draw this one on its own, and empty the page filled longest ago at the next frame's
      // start, atlWipe; before, once every page was full and drawn from each frame, none was ever emptied again and every
      // new picture got a texture of its own for the rest of the battle)
      if (atl[a].used === S.frame) { R.atlFull = (R.atlFull || 0) + 1; atlWipe = true; return null; }
      emptyAtlas(atl[a]);
    }
    const A = atl[a], sh = A.sh;
    if (sh.x + w > ATL - 2) { sh.y += sh.h + GAP; sh.x = 0; sh.h = 0; }   // (ATL - 2: the last column keeps a white pixel, for coloured shapes in the same run)
    e = { a, gen: A.gen, x: sh.x, y: sh.y, w, h, n: false };
    sh.x += w + GAP; sh.h = Math.max(sh.h, h);   // (2 px apart: a unit's edge reads one texel past its own)
    gl.bindTexture(gl.TEXTURE_2D, A.t);
    clearRing(e.x, e.y, w, h);   // (the gap round it emptied: a page used again keeps old pixels there, and units' edges read it)
    if (RING_PROBE && R.probeOn) probeRing(e.x, e.y, w, h);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    A.used = S.frame; place.set(img, e); img._ae = e;
    return e;
  }
  // ?gl=ringprobe (a test only, tools/look/unit-vis.js probe): pictures 5 px apart, and solid magenta painted 3 texels out
  // from each, just past the clear ring, standing in for a neighbour. Sampling that stays in the ring draws a frame the
  // same as without it; any texel read from past it shows.
  const RING_PROBE = /[?&]gl=ringprobe\b/.test(q), GAP = RING_PROBE ? 5 : 2;
  let mag = null;
  R.probeOn = RING_PROBE;
  // (the test turns the magenta on and off on one paused frame: every page wiped and emptied, so the same pictures are
  // placed again at the same spots, with or without it)
  R.probeSet = (on) => {
    R.probeOn = !!on;
    if (!atl) return;
    const z = new Uint8Array(ATL * 64 * 4);
    for (const A of atl) { gl.bindTexture(gl.TEXTURE_2D, A.t); for (let y = 0; y < ATL; y += 64) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, ATL - 1, 64, gl.RGBA, gl.UNSIGNED_BYTE, z); emptyAtlas(A); }
  };
  const PD = /[?&]probed=2\b/.test(q) ? 2 : 3;   // (probed=2: the positive control, magenta inside the ring: it must show)
  function probeRing(x, y, w, h) {
    if (!mag) { mag = new Uint8Array((ATL + 8) * 4); for (let i = 0; i < mag.length; i += 4) { mag[i] = 255; mag[i + 1] = 0; mag[i + 2] = 255; mag[i + 3] = 255; } }
    const x0 = Math.max(0, x - PD), x1 = Math.min(ATL - 1, x + w + PD);
    for (const yy of [y - PD, y + h + PD - 1]) if (yy >= 0 && yy < ATL) gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, yy, x1 - x0, 1, gl.RGBA, gl.UNSIGNED_BYTE, mag);
    for (const xx of [x - PD, x + w + PD - 1]) if (xx >= 0 && xx < ATL - 1) { const y0 = Math.max(0, y - PD), y1 = Math.min(ATL, y + h + PD); gl.texSubImage2D(gl.TEXTURE_2D, 0, xx, y0, 1, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, mag); }
  }
  let zeros = null;   // (transparent pixels for two rows of PIC_MAX + 4, made once)
  function clearRing(x, y, w, h) {   // the two texels all round a picture just placed (a unit's edge reads them)
    if (!zeros) zeros = new Uint8Array((PIC_MAX + 4) * 2 * 4);
    const x0 = Math.max(0, x - 2), x1 = Math.min(ATL - 1, x + w + 2), y0 = Math.max(0, y - 2), y1 = Math.min(ATL, y + h + 2);
    const row = (yy) => { const a = Math.max(0, yy), b = Math.min(ATL, yy + 2); if (b > a) gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, a, x1 - x0, b - a, gl.RGBA, gl.UNSIGNED_BYTE, zeros); };
    const col = (xx) => { const a = Math.max(0, xx), b = Math.min(ATL - 1, xx + 2); if (b > a) for (let yy = y0; yy < y1; yy += PIC_MAX + 4) { const n = Math.min(PIC_MAX + 4, y1 - yy); gl.texSubImage2D(gl.TEXTURE_2D, 0, a, yy, b - a, n, gl.RGBA, gl.UNSIGNED_BYTE, zeros); } };
    row(y - 2); row(y + h); col(x - 2); col(x + w);
  }
  // Glitch report (diagnostics build: DIAG > Report glitch). R.capture() resolves after the next whole frame with: the frame
  // as drawn (read back from the canvas), every atlas page (the rows in use), the eviction log, and a check of every
  // picture that frame drew from an atlas: its copy there against the picture itself (alpha at a grid of points), so a
  // picture shown from a spot another picture has since taken is named. Nothing is gathered until it is asked for.
  let capWant = null, capImgs = null, capReady = null;
  if (/[?&]gl=test\b/.test(q)) R.testScribble = (img) => {   // (tests only: blank a picture's atlas copy, as an overwrite would; the report must name it)
    const e = place.get(img); if (!e || !atl[e.a]) return false;
    gl.bindTexture(gl.TEXTURE_2D, atl[e.a].t); gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, e.w, e.h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(e.w * e.h * 4)); return true;
  };
  R.capture = () => new Promise((resolve, reject) => { capWant = { resolve, reject }; capImgs = null; capReady = null; });
  // (2026-12-02: made light for phones. The first version read both 2048 px pages whole, kept a display copy of each and made
  // a canvas and an image of that size for its JPEG, some 80 MB at once: on the owner's iPhone, already at its limit in a 3 v 3,
  // tapping Report glitch got the page killed. Now nothing over a few MB is held: the frame halved when big, each page read
  // 64 rows at a time into one buffer and kept as a quarter-size preview, and each picture checked by reading its own rectangle.)
  const jpegOf = (w, h, fill, q) => { const c = mkCanvas(w, h), x = c.getContext('2d'), d = x.createImageData(w, h); fill(d.data); x.putImageData(d, 0, 0); const u = c.toDataURL('image/jpeg', q); c.width = c.height = 1; return u; };
  const PV = 4, STRIP = 64;
  function capture(imgs) {
    const out = { frame: null, pages: [], log: R.atlLog.slice(), checked: 0, mismatches: [], houses: [] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, st = W > 800 ? 2 : 1, fw = Math.floor(W / st), fh = Math.floor(H / st);
    let fp = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, fp);
    out.frame = { w: W, h: H, jpeg: jpegOf(fw, fh, (d) => { for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const i = ((H - 1 - y * st) * W + x * st) * 4, o = (y * fw + x) * 4; d[o] = fp[i]; d[o + 1] = fp[i + 1]; d[o + 2] = fp[i + 2]; d[o + 3] = 255; } }, 0.8) };
    fp = null;
    const fb = gl.createFramebuffer(), buf = new Uint8Array(ATL * STRIP * 4);
    for (let a = 0; a < (atl ? atl.length : 0); a++) {   // each page as a quarter-size preview, over a grey check so empty and black differ
      const A = atl[a], rows = Math.min(ATL, A.sh.y + A.sh.h + 2), pw = ATL / PV, ph = Math.max(1, Math.ceil(rows / PV));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, A.t, 0);
      const jpeg = jpegOf(pw, ph, (d) => {
        for (let y0 = 0; y0 < rows; y0 += STRIP) {
          const n = Math.min(STRIP, rows - y0);
          gl.readPixels(0, y0, ATL, n, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          for (let yy = (PV - (y0 % PV)) % PV; yy < n; yy += PV) {
            const oy = (y0 + yy) / PV; if (oy >= ph) break;
            for (let ox = 0; ox < pw; ox++) {
              const i = (yy * ATL + ox * PV) * 4, al = buf[i + 3], bg = ((ox >> 1) + (oy >> 1)) & 1 ? 70 : 110, o = (oy * pw + ox) * 4, k = (255 - al) / 255;
              d[o] = buf[i] + bg * k; d[o + 1] = buf[i + 1] + bg * k; d[o + 2] = buf[i + 2] + bg * k; d[o + 3] = 255;
            }
          }
        }
      }, 0.75);
      out.pages.push({ page: a, gen: A.gen, rows, scale: 1 / PV, jpeg });
    }
    const sc = mkCanvas(8, 8), sx = sc.getContext('2d', { willReadFrequently: true });
    let rect = new Uint8Array(4), boundPage = -1;
    const check = (img, label) => {
      const e = place.get(img);
      if (!e) return { where: 'own texture or not drawn' };
      const A = atl[e.a], live = A && A.gen === e.gen;
      if (!live) return { where: 'page ' + e.a + ' (evicted since)', stale: true };
      if (boundPage !== e.a) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, A.t, 0); boundPage = e.a; }
      if (rect.length < e.w * e.h * 4) rect = new Uint8Array(e.w * e.h * 4);
      gl.readPixels(e.x, e.y, e.w, e.h, gl.RGBA, gl.UNSIGNED_BYTE, rect);   // (this picture's spot only: rows in the order they were put in)
      if (sc.width < img.width || sc.height < img.height) { sc.width = Math.max(sc.width, img.width); sc.height = Math.max(sc.height, img.height); }
      sx.clearRect(0, 0, img.width, img.height); sx.drawImage(img, 0, 0);
      const src = sx.getImageData(0, 0, img.width, img.height).data;
      let n = 0, bad = 0;
      for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 6; gx++) {
        const x = Math.min(img.width - 1, Math.floor((gx + 0.5) * img.width / 6)), y = Math.min(img.height - 1, Math.floor((gy + 0.5) * img.height / 6));
        const a1 = src[(y * img.width + x) * 4 + 3], a2 = rect[(y * e.w + x) * 4 + 3];
        n++; if (Math.abs(a1 - a2) > 40) bad++;
      }
      out.checked++;
      const r = { where: 'page ' + e.a + ' at ' + e.x + ',' + e.y + ' (' + e.w + 'x' + e.h + ')', badPoints: bad + '/' + n };
      if (bad > n * 0.2) out.mismatches.length < 40 && out.mismatches.push(Object.assign({ label, key: (img._vox && (img._vox.mkey || null)) || null }, r));
      return r;
    };
    let k = 0;
    for (const img of imgs) { if (k++ > 2500) break; try { check(img, null); } catch (_) {} }
    if (typeof housePics === 'function') for (const h of housePics()) { try { out.houses.push(Object.assign({ id: h.id, type: h.type, held: h.n, team: h.team, stage: h.stage, hp: h.hp, size: h.img.width + 'x' + h.img.height }, check(h.img, 'house ' + h.id))); } catch (_) {} }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    sc.width = sc.height = 1;
    return out;
  }
  // (every page emptied, for the diagnostics build's glitch report: when, which page, how full it was)
  R.atlLog = [];
  function emptyAtlas(A) {
    R.atlLog.push({ frame: R.frames, gt: typeof G !== 'undefined' && G ? Math.round(G.t * 10) / 10 : null, page: atl ? atl.indexOf(A) : -1, gen: A.gen, rowsUsed: A.sh.y + A.sh.h, wipe: !!atlWipe });
    if (R.atlLog.length > 60) R.atlLog.shift();
    if (typeof DIAG !== 'undefined' && DIAG.event) DIAG.event('atlas-evict', 'page ' + (atl ? atl.indexOf(A) : -1) + ' at ' + (typeof G !== 'undefined' && G ? Math.round(G.t) : '?') + ' s');
    emptyAtlas0(A);
  }
  function emptyAtlas0(A) { A.gen++; A.sh = { x: 0, y: 0, h: 0 }; A.born = R.frames; R.atlEmptied = (R.atlEmptied || 0) + 1; }
  function fits(A, w, h) { const sh = A.sh; return (sh.x + w <= ATL - 2 && sh.y + Math.max(sh.h, h) <= ATL) || (sh.y + sh.h + GAP + h <= ATL && w <= ATL - 2); }
  function newAtlas() {
    const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, ATL, ATL);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const A = { t: mk(), n: mk(), gen: 0, used: 0, born: R.frames, sh: { x: 0, y: 0, h: 0 } };
    gl.bindTexture(gl.TEXTURE_2D, A.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, ATL - 1, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));   // (the white pixel)
    whiteAt.set(A.t, [(ATL - 0.5) / ATL, 0.5 / ATL]);
    return A;
  }
  // A picture's normal map, from its voxel model: voxel.js renderVox's projection and painter's order, kept per pixel as
  // the surface's direction and height instead of a lit colour (null: not from a model, or it would not line up).
  function nrmPic(img) {
    const V = img._vox;
    if (!V || typeof renderVox !== 'function') return null;
    const m = V.m || model(V.mkey, V.build), s = m.surf || (m.surf = surfaceOf(m)), opts = V.opts || {};
    let angle = V.angle;
    const scale = opts.scale || 1, SS = SUPER * scale;
    if (!opts.flat) angle += VIEW.rot;
    const F = opts.flat ? 1 : VIEW.F, VKk = opts.flat ? FLAT_VK : VIEW_VK, ca = Math.cos(angle), sa = Math.sin(angle), ext = 0.5 * (Math.abs(ca) + Math.abs(sa)), n = s.n;
    const px = new Float32Array(n), py = new Float32Array(n);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const cx = s.xs[i] + 0.5, cy = s.ys[i] + 0.5 + (m.py || 0), xr = cx * ca - cy * sa, yr = (cx * sa + cy * ca) * F, z = s.zs[i];
      px[i] = xr; py[i] = yr;
      minX = Math.min(minX, xr - ext); maxX = Math.max(maxX, xr + ext); minY = Math.min(minY, yr - ext * F - (z + 1) * VKk); maxY = Math.max(maxY, yr + ext * F - z * VKk);
    }
    minX = Math.floor(minX); minY = Math.floor(minY);
    const W = Math.max(1, Math.ceil((maxX - minX) * scale) + 1), H = Math.max(1, Math.ceil((maxY - minY) * scale) + 1);
    if (W !== img.width || H !== img.height) return null;
    const BW = W * SUPER, BH = H * SUPER, buf = new Uint32Array(BW * BH), order = new Uint32Array(n), key = new Float64Array(n);
    for (let i = 0; i < n; i++) { order[i] = i; key[i] = py[i] / F * VKk + s.zs[i] * F; }
    order.sort((p, q2) => key[p] - key[q2]);
    for (let k = 0; k < n; k++) {
      const i = order[k], z = s.zs[i], nxr = s.nx[i] * ca - s.ny[i] * sa, nyr = s.nx[i] * sa + s.ny[i] * ca;
      const pix = (255 << 24) | ((typeof M_GLOW !== 'undefined' && s.mat[i] === M_GLOW ? 1 : Math.min(255, Math.max(2, Math.round((z + 0.5) * 3)))) << 16)   // (blue: height, 2 and up; 1: a glowing part, which the sun does not light) | (Math.round((nyr * 0.5 + 0.5) * 255) << 8) | Math.round((nxr * 0.5 + 0.5) * 255);
      const x0 = Math.floor((px[i] - ext - minX) * SS), x1 = Math.ceil((px[i] + ext - minX) * SS);
      const y0 = Math.floor((py[i] - ext * F - (z + 1) * VKk - minY) * SS), y1 = Math.ceil((py[i] + ext * F - z * VKk - minY) * SS);
      for (let yy = Math.max(0, y0); yy < Math.min(BH, y1); yy++) { const row = yy * BW; for (let xx = Math.max(0, x0); xx < Math.min(BW, x1); xx++) buf[row + xx] = pix; }
    }
    const c = mkCanvas(W, H), d = c.getContext('2d').createImageData(W, H), D = d.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // the middle sample of each pixel (crisp: directions are not averaged)
      const p = buf[(y * SUPER + (SUPER >> 1)) * BW + x * SUPER + (SUPER >> 1)] || buf[(y * SUPER) * BW + x * SUPER];
      if (!p) continue;
      const o = (y * W + x) * 4; D[o] = p & 255; D[o + 1] = (p >> 8) & 255; D[o + 2] = (p >> 16) & 255; D[o + 3] = 255;
    }
    c.getContext('2d').putImageData(d, 0, 0);
    return c;
  }
  R.nrmPic = nrmPic;   // (tools/bake-normals.js)
  function withNormal(img, e) {
    if (e.n || nrmSpend > NRM_MS) return;
    const t0 = performance.now(), fresh = img._nrm === undefined, c = fresh ? (img._nrm = nrmPic(img)) : img._nrm;
    nrmSpend += performance.now() - t0;
    e.n = true;
    // With the caps on (phones and computers): the normal map is worked out once and kept on the picture (_nrm), so how to make it is let go: _vox's build
    // closure held the model (a collapse piece, a damage stage's base) and kept it from art.js's caps (2026-12-17).
    if (fresh && img._vox && MODEL_CAP !== Infinity) img._vox = c ? { mkey: img._vox.mkey || null } : { mkey: img._vox.mkey || null, gone: true };
    if (!c) { e.none = true; if (img._vox) R.nrmMismatch = (R.nrmMismatch || 0) + 1; else if (!img._shade) R.nrmNone = (R.nrmNone || 0) + 1; return; }   // (counts: a model's picture that did not line up; a picture not from a model)
    gl.bindTexture(gl.TEXTURE_2D, atl[e.a].n); gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, gl.RGBA, gl.UNSIGNED_BYTE, c);
    R.normals = (R.normals || 0) + 1;
  }
  // Which picture each sprite came from (models.js sprite, wrapped here: models.js and voxel.js are not changed, as the
  // baked sprites' check hashes them), so its normal map can be worked out later; baked sprites get it when first asked for.
  // Phones (art.js MODEL_CAP): a picture holds its model weakly, so the cap can let it go. nrmPic reads `m` (unchanged: the
  // baked sheets' checks hash its text): the model while it lives, else built again from mkey and build (set by the sprite
  // wrapper below), else an empty model, whose size never matches a picture, so no normal map.
  // With the caps on (phones and computers): a collapse piece's picture rebuilds its model from the piece set found by name (art.js PIECE_CAP), not through
  // models.js's closure, which held the piece (and so its set) for as long as the picture lived (2026-12-17).
  const pieceBuild = (mkey) => {
    const r = /^(P.*s\d+)(?:p(\d+)t(\d+)|(base))$/.exec(mkey);
    if (!r || typeof pieceSets === 'undefined') return null;
    const sk = r[1], i = +r[2], step = +r[3], base = !!r[4], none = () => new VModel(0, 0, 1, 1, 1);
    return () => { const set = pieceSets.get(sk); if (!set) return none(); if (base) return set.base; const q = set.parts[i]; return q ? tipModel(q.m, q.ax, q.ay, step) : none(); };
  };
  const weakVox = (m, angle, opts) => {
    const w = new WeakRef(m);
    return { mw: w, angle, opts, get m() { const x = w.deref(); return x && x.col ? x : this.mkey ? model(this.mkey, this.build) : new VModel(0, 0, 1, 1, 1); } };
  };
  if (typeof renderVox === 'function') {   // every voxel picture: its model, facing and options
    const origR = renderVox;
    renderVox = function (m, angle, opts) { const out = origR(m, angle, opts); if (out && out.img && !(opts && opts.normal)) { out.img._vox = typeof WeakRef === 'function' && MODEL_MADE && MODEL_MADE.has(m) ? weakVox(m, angle, opts) : { m, angle, opts }; if (out.sh) out.sh._shade = true; } return out; };   // (_shade: a cast shadow, flat: no normal map)
  }
  if (typeof sprite === 'function') {
    const orig = sprite;
    sprite = function (mkey, build, angle, fkey, opts) {
      const s2 = orig(mkey, build, angle, fkey, opts);
      if (s2 && s2.img && s2.img._vox && s2.img._vox.mw && !s2.img._vox.mkey) {   // (made just now from a model: how to build it again)
        const flat = FLAT_PASS, k = (flat ? mkey + '~flat' : mkey) + '|' + fkey;
        if (spriteCache2.get(k) === s2) Object.assign(s2.img._vox, { mkey: flat ? mkey + '~flat' : mkey, build: MODEL_CAP === Infinity ? build : pieceBuild(mkey) || build });
      } else if (s2 && s2.img && !s2.img._vox && !(s2.img._k > 1)) {   // (an HD picture not rendered here: its normals come baked, normals-hd/, or none)
        const flat = FLAT_PASS, k = (flat ? mkey + '~flat' : mkey) + '|' + fkey;
        if (spriteCache2.get(k) === s2) s2.img._vox = { mkey: flat ? mkey + '~flat' : mkey, build, angle, opts: flat ? Object.assign({}, opts, { flat: true }) : opts };
      }
      return s2;
    };
  }
  // Bits that are not pictures (pixels, lines, paths, text, unusual blends) are drawn on the 2D layer and, before the next
  // picture or the next thing in the list, cut out of it at the box they cover into a per-frame atlas (ATLAS px squares),
  // as a quad of their own in the same order: so a flag behind a unit no longer shows through it.
  const ATLAS = 1024, BLENDS = { 'source-over': 0, lighter: 1, multiply: 2, screen: 3 };
  let atlases = [], shelf = null, dirty = null, pathBox = null;
  const grow = (b, x, y, r) => { if (!b) return [x - r, y - r, x + r, y + r]; b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); return b; };
  // The stand-in's transform, read from the canvas once until it is changed through the stand-in (getTransform makes a new
  // matrix each time: it was a good part of the cost of recording each unit).
  let mCache = null;
  // A quad's record, reused from frame to frame (R.opt.pool): the list was about 15,000 new objects and corner arrays a frame
  // zoomed out over a big battle, about 3 MB a frame for the collector (Taylor's RTX 5080, 2026-12-16). Every field is set to
  // its default here, the caller writes the corners into r.q and the rest. Records are only used within their frame (R.keep
  // keeps copies), and the pool starts again at each frame's main list.
  const POOL = []; let poolN = 0;
  R.cacheSizes = () => ({ pool: POOL.length });   // (memory checks: frame-bench.js retain)
  function nq() {
    let r = R.opt.pool ? POOL[poolN] : null;
    if (!r) { r = { img: null, x: null, q: [0, 0, 0, 0, 0, 0, 0, 0], u0: 0, v0: 0, u1: 1, v1: 1, a: 1, b: 0, d: 0, fractional: false, s: 0, col: null, atlas: undefined, tex: null, ntex: null, u2: false, glt: null, src: null }; if (R.opt.pool) POOL[poolN] = r; }
    else { r.img = null; r.x = null; r.u0 = 0; r.v0 = 0; r.u1 = 1; r.v1 = 1; r.fractional = false; r.s = 0; r.col = null; r.atlas = undefined; r.tex = null; r.ntex = null; r.u2 = false; r.glt = null; r.src = null; if (r.q.length !== 8) r.q = [0, 0, 0, 0, 0, 0, 0, 0]; }
    if (R.opt.pool) poolN++;
    return r;
  }
  const curM = () => mCache || (mCache = lctx.getTransform());
  const tp = (x, y) => { const m = curM(); return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; };
  const rnd = (v) => RS > 1 ? Math.round(v * RS) / RS : Math.round(v);
  const rndU = (v) => Math.round(v * U2) / U2;   // (units2x: a unit's pictures on the layer's finer grid)
  // units2x: every recorded quad says whether it belongs to a unit (R.u2on when it was recorded)
  const pushU2 = function (...a) { for (const r of a) r.u2 = R.u2on; return Array.prototype.push.apply(this, a); };   // (a picture's spot: whole pixels of the frame)
  const scl = () => { const m = curM(); return Math.hypot(m.a, m.b) + Math.hypot(m.c, m.d); };
  // (stage 3) The blend the bits are drawn with: when it changes between two WebGL does, what is on the layer is cut out
  // first and drawn with its own (a glow drawn 'lighter' adds, as in 2D); other blends act on the layer as it is.
  let dirtyOp = 'source-over';
  // A fill style that is one colour: [r, g, b, a] in 0..1 (the canvas gives it back as #rrggbb or rgba(...)), else null.
  let clipped = false, segs = [], segOk = true, last = null, softN = 0, subs = [], curved = false, shut = false;
  // (round 6, 2026-12-16, R.opt.sides: a small one with fewer sides, as many as keep its edge within a quarter of a pixel of the
  // frame (RS) of the true curve, 8 to 24 in fours: a blood pool's 12 ellipses were 132 quads of a body's 200)
  const sidesFor = (r) => { const e = 0.25 / Math.max(1e-6, r * RS); if (e >= 1) return 8; const n = Math.ceil(Math.PI / Math.acos(1 - e) / 4) * 4; return n < 8 ? 8 : n > 24 ? 24 : n; };
  // A whole ellipse (centre, radii, turn, start and end angles) as a new subpath of 24 sides, if it starts one; else false.
  function whole(x, y, rx, ry, rot, a0, a1) {
    if (!(Math.abs(a1 - a0) >= Math.PI * 2 - 1e-6) || !(rx > 0 && ry > 0)) return false;
    const L = subs[subs.length - 1];
    if (L && (L.length > 2 || shut)) return false;   // (joined to what came before)
    if (L) subs.pop();
    const P = [], c = Math.cos(rot || 0), sn = Math.sin(rot || 0), N = R.opt.sides ? sidesFor(Math.max(rx, ry) * scl()) : 24;
    for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2, ex = Math.cos(t) * rx, ey = Math.sin(t) * ry; P.push(...tp(x + ex * c - ey * sn, y + ex * sn + ey * c)); }
    P.ring = true;   // (a closed outline: stroke() draws it as lines too)
    subs.push(P); shut = true; last = null;
    return true;
  }
  // A polygon (screen px, x y x y...) that turns one way only (a triangle fan fills it exactly).
  const convex = (P) => {
    const n = P.length / 2; if (n < 3) return false;
    let sg = 0;
    for (let i = 0; i < n; i++) {
      const ax = P[2 * i], ay = P[2 * i + 1], bx = P[(2 * i + 2) % P.length], by = P[(2 * i + 3) % P.length], cx = P[(2 * i + 4) % P.length], cy = P[(2 * i + 5) % P.length];
      const cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
      if (Math.abs(cr) < 1e-6) continue;
      if (!sg) sg = Math.sign(cr); else if (Math.sign(cr) !== sg) return false;
    }
    return sg !== 0;
  }; const clipStack = [], solids = new Map(), softPool = [];
  function solid(fs) {
    if (typeof fs !== 'string') return null;
    let c = solids.get(fs);
    if (c === undefined) {
      let m;
      if (fs[0] === '#' && fs.length === 7) c = [parseInt(fs.slice(1, 3), 16) / 255, parseInt(fs.slice(3, 5), 16) / 255, parseInt(fs.slice(5, 7), 16) / 255, 1];
      else if ((m = fs.match(/^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/))) c = [m[1] / 255, m[2] / 255, m[3] / 255, m[4] === undefined ? 1 : +m[4]];
      else c = null;
      if (solids.size > 4000) solids.clear();
      solids.set(fs, c);
    }
    return c;
  }
  const mark = (b) => {
    if (!b) return;
    const op = lctx.globalCompositeOperation;
    if (BLENDS[op] === undefined) R.unsupported[op] = (R.unsupported[op] || 0) + 1;
    else if (op !== dirtyOp) { if (dirty) flush(); dirtyOp = op; }
    if (R.bitLog && !dirty) R.bitWhy = (new Error().stack || '').split('\n').slice(3, 7).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\/([^/]+)\)$/, '$1')).join(' < ');   // (tools/sim/frame-bench.js probe: who made each cut-out)
    dirty = dirty ? grow(grow(dirty, b[0], b[1], 0), b[2], b[3], 0) : b.slice();
  };
  function atlasSpot(w, h) {
    if (w > ATLAS - 2 || h > ATLAS) return null;
    if (!shelf || shelf.x + w > ATLAS - 2) { if (shelf) { shelf.y += shelf.h; shelf.x = 0; shelf.h = 0; } }
    if (!shelf || shelf.y + h > ATLAS) {
      const i = shelf ? shelf.i + 1 : 0;
      if (!atlases[i]) atlases[i] = { c: mkCanvas(ATLAS, ATLAS), t: null };
      const ac = atlases[i].c.getContext('2d'); ac.clearRect(0, 0, ATLAS, atlases[i].h || ATLAS); ac.fillStyle = '#fff'; ac.fillRect(ATLAS - 1, 0, 1, 1); atlases[i].used = true; atlases[i].h = 1;   // (top right: a white pixel, see whiteAt)
      shelf = { i, x: 0, y: 0, h: 0 };
    }
    const at = { i: shelf.i, x: shelf.x, y: shelf.y };
    shelf.x += w + 1; shelf.h = Math.max(shelf.h, h + 1);
    atlases[shelf.i].h = Math.max(atlases[shelf.i].h || 0, shelf.y + h + 1);   // (how far down it is used: only that is uploaded)
    return at;
  }
  function flush() {
    if (!dirty) return;
    flush1();
  }
  function flush1() {
    const W = layer.width, H = layer.height, x0 = Math.max(0, Math.floor(dirty[0]) - 1), y0 = Math.max(0, Math.floor(dirty[1]) - 1);
    const x1 = Math.min(W, Math.ceil(dirty[2]) + 1), y1 = Math.min(H, Math.ceil(dirty[3]) + 1), w = x1 - x0, h = y1 - y0;
    dirty = null;
    if (w <= 0 || h <= 0) return;
    R.bitPx = (R.bitPx || 0) + w * h;   // (the area cut out this frame: each px copied to an atlas and uploaded)
    if (R.bitLog && R.bitLog.length < 400) R.bitLog.push({ w, h, op: dirtyOp, why: R.bitWhy });
    const raw = layer.getContext('2d'), PC = 512;   // (a big box in pieces)
    for (let py = y0; py < y1; py += PC) for (let px = x0; px < x1; px += PC) {
      const pw = Math.min(PC, x1 - px), ph = Math.min(PC, y1 - py), at = atlasSpot(pw, ph);
      if (!at) continue;
      atlases[at.i].c.getContext('2d').drawImage(layer, px, py, pw, ph, at.x, at.y, pw, ph);
      rec.push({ atlas: at.i, q: [px, py, px + pw, py, px, py + ph, px + pw, py + ph], u0: at.x / ATLAS, v0: at.y / ATLAS, u1: (at.x + pw) / ATLAS, v1: (at.y + ph) / ATLAS, a: 1, b: BLENDS[dirtyOp] || 0, d: depth });
      R.bits = (R.bits || 0) + 1;
    }
    const m = raw.getTransform(); raw.setTransform(1, 0, 0, 1, 0, 0); raw.clearRect(x0, y0, w, h); raw.setTransform(m);
  }
  R.unsupported = {};
  // units2x: what was drawn on the layer so far (canvas bits) is cut out before a unit begins or ends, so it is tagged
  // with what it belongs to, not with what follows it.
  let u2on = false;
  Object.defineProperty(R, 'u2on', { get: () => u2on, set: (v) => { v = !!v; if (v !== u2on && rec && U2) flush(); u2on = v; } });
  R.listBegin = (v, over) => {
    if (failed || !gl) return null;
    if (!over) { R.lit = false; impWipe(); }
    try { if (!P2) init2(); } catch (err) { failed = true; lose('list: ' + (err && err.message)); console.warn('WebGL list off:', err); note('list off: ' + (err && err.message)); return null; }
    if (layer.width !== FW || layer.height !== FH) { layer.width = FW; layer.height = FH; lctx = uprightCtx(layer.getContext('2d')); }
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height);
    if (over) { lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.upright = false; } else { lctx.setTransform(v.getTransform()); lctx.upright = v.upright; }   // (over: screen px of the canvas) lctx.imageSmoothingEnabled = false; lctx.globalAlpha = 1; lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = '#000'; lctx.strokeStyle = '#000'; lctx.lineWidth = 1;
    R.ufxOk = !over; R.ufx = null;   // (art.js marks units' pictures only while the list is recorded here)
    rec = []; if (U2 && !over) rec.push = pushU2; dirty = null; dirtyOp = 'source-over'; pathBox = null; shelf = null; depth = -1; if (!over) { poolN = 0; R.bits = 0; R.bitPx = 0; R.kept = 0; softN = 0; }
    for (const a of atlases) a.used = false;
    // (fixed arguments, not ...a: an array per picture drawn, thousands a frame)
    const draw = function (img, a0, a1, a2, a3, a4, a5, a6, a7) {
      if (!img || !img.width || !img.height || (img.complete === false)) return;
      const n = arguments.length - 1;
      // (K: an HD picture's pixels per world pixel (art.js hdArgs): sizes and the source rectangle in world pixels, its
      // texture coordinates in its own)
      const K = img._k > 1 ? img._k : 1, IW = img.width / K, IH = img.height / K;
      const n8 = n === 8, dx = n8 ? a4 : a0, dy = n8 ? a5 : a1;
      const w = n === 2 ? IW : n8 ? a6 : a2, h = n === 2 ? IH : n8 ? a7 : a3;
      const sx = n8 ? a0 : 0, sy = n8 ? a1 : 0, sw = n8 ? a2 : IW, sh = n8 ? a3 : IH;
      const m = curM(), sprite = img._ox !== undefined;
      const fractional = R.unitSubpixel && sprite && !lctx.upright && n !== 8;
      const r = nq(), q = r.q;
      if (!sprite && !lctx.upright) {
        const x1 = dx + w, y1 = dy + h;
        q[0] = m.a * dx + m.c * dy + m.e; q[1] = m.b * dx + m.d * dy + m.f; q[2] = m.a * x1 + m.c * dy + m.e; q[3] = m.b * x1 + m.d * dy + m.f;
        q[4] = m.a * dx + m.c * y1 + m.e; q[5] = m.b * dx + m.d * y1 + m.f; q[6] = m.a * x1 + m.c * y1 + m.e; q[7] = m.b * x1 + m.d * y1 + m.f;
      } else {
        const ax = sprite ? dx - img._ox - sx : dx + w / 2, ay = sprite ? dy - img._oy - sy : dy + h / 2;
        const x = m.a * ax + m.c * ay + m.e + dx - ax, y = m.b * ax + m.d * ay + m.f + dy - ay, rr = R.u2on ? rndU : rnd;
        const X = fractional ? x : rr(x), Y = fractional ? y : rr(y);
        q[0] = X; q[1] = Y; q[2] = X + w; q[3] = Y; q[4] = X; q[5] = Y + h; q[6] = X + w; q[7] = Y + h;
      }
      const op = lctx.globalCompositeOperation, b = BLENDS[op];
      if (b === undefined) {   // a blend WebGL is not asked to do: drawn on the layer, cut out in order like the other bits
        mark([Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]), Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7])]);
        if (n8) lctx.drawImage(img, a0, a1, a2, a3, a4, a5, a6, a7); else if (n === 4) lctx.drawImage(img, a0, a1, a2, a3); else lctx.drawImage(img, a0, a1);
        return;
      }
      flush();
      r.img = img; r.x = R.ufx; r.u0 = sx / IW; r.v0 = sy / IH; r.u1 = (sx + sw) / IW; r.v1 = (sy + sh) / IH; r.a = lctx.globalAlpha; r.b = b; r.d = depth; r.fractional = fractional;
      r.s = lctx.imageSmoothingEnabled && (Math.abs(w) !== sw || Math.abs(h) !== sh) ? 1 : 0;
      rec.push(r);   // (s: stretched with smoothing on, as the haze past the edge: sampled smooth)
    };
    // The canvas's own drawImage (trees, with their sway's shear): through the transform as it is, no upright anchor.
    const rawDraw = function (img) { const up = lctx.upright, ox = img._ox; lctx.upright = false; if (ox !== undefined) img._ox = undefined; try { draw.apply(null, arguments); } finally { lctx.upright = up; if (ox !== undefined) img._ox = ox; } };
    // A tree standing (art.js drawTree): its picture whole at x, y in the view, sheared about its foot's height fy by c (the
    // transform (1, 0, c, 1, -c fy, 0), as drawTree sets it), put straight in the list: the same quad rawDraw makes, without
    // setting the transform on the layer and back for each of thousands of trees. false: not done (drawTree draws it as before).
    const shear = (img, c, fy, x, y) => {
      if (!R.opt.tree || !img || !img.width || !img.height || img.complete === false) return false;
      const b = BLENDS[lctx.globalCompositeOperation];
      if (b === undefined) return false;   // (upright or not: rawDraw sets upright aside for a tree too. The upright test here kept every tree
      // of the main view on the slow path, 2026-12-16 to round 4: Taylor's trees stayed at 2.8 ms a frame)
      const K = img._k > 1 ? img._k : 1, w = img.width / K, h = img.height / K, y1 = y + h, e = -c * fy;
      flush();
      const r = nq(), q = r.q;
      q[0] = x + c * y + e; q[1] = y; q[2] = x + w + c * y + e; q[3] = y; q[4] = x + c * y1 + e; q[5] = y1; q[6] = x + w + c * y1 + e; q[7] = y1;
      r.img = img; r.x = R.ufx; r.a = lctx.globalAlpha; r.b = b; r.d = depth;
      rec.push(r);
      return true;
    };
    // Straight segments (screen px, x0 y0 x1 y1 ...) cut into the dashes of pattern D (user units, as setLineDash) from offset
    // off, as the canvas does: the dashes measured in the path's own units (m: the transform), started again at each subpath.
    function dashSegs(S, D, off, m) {
      if (D.length % 2) D = D.concat(D);
      let tot = 0; for (const v of D) tot += v;
      const det = m.a * m.d - m.b * m.c;
      if (!(tot > 0) || !det) return S;
      const out = []; let px = NaN, py = NaN, k = 0, rem = 0;
      for (let i = 0; i < S.length; i += 4) {
        const x0 = S[i], y0 = S[i + 1], x1 = S[i + 2], y1 = S[i + 3], dx = x1 - x0, dy = y1 - y0;
        if (x0 !== px || y0 !== py) {   // a new subpath: the pattern from its offset
          let ph = ((off % tot) + tot) % tot; k = 0;
          while (ph >= D[k] && D[k] < tot) { ph -= D[k]; k = (k + 1) % D.length; }
          rem = D[k] - ph;
        }
        px = x1; py = y1;
        const ux = (m.d * dx - m.c * dy) / det, uy = (-m.b * dx + m.a * dy) / det, UL = Math.hypot(ux, uy);
        if (!(UL > 0)) continue;
        let t = 0;
        while (t < UL) {
          const e = Math.min(UL, t + rem);
          if (k % 2 === 0 && e > t) out.push(x0 + dx * t / UL, y0 + dy * t / UL, x0 + dx * e / UL, y0 + dy * e / UL);
          if (t + rem <= UL) { k = (k + 1) % D.length; rem = D[k]; } else rem -= e - t;
          t = e;
        }
      }
      return out;
    }
    // What a drawing call covers on the layer (screen px), so it can be cut out.
    const lw = () => (lctx.lineWidth || 1) * scl() / 2 + 2;
    const hooks = {
      beginPath() { pathBox = null; segs = []; segOk = true; last = null; subs = []; curved = false; shut = false; lctx.beginPath(); },
      closePath() { const P = subs[subs.length - 1]; if (P && last && P.length >= 4) { segs.push(last[0], last[1], P[0], P[1]); last = [P[0], P[1]]; } else segOk = false; lctx.closePath(); },
      moveTo(x, y) { const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, 0); last = [X, Y]; subs.push([X, Y]); shut = false; lctx.moveTo(x, y); },
      lineTo(x, y) { if (shut) curved = true; const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, 0); if (last) segs.push(last[0], last[1], X, Y); else segOk = false; last = [X, Y]; if (subs.length) subs[subs.length - 1].push(X, Y); else subs.push([X, Y]); lctx.lineTo(x, y); },
      quadraticCurveTo(a, b, x, y) { segOk = false; curved = true; for (const [p, q] of [[a, b], [x, y]]) { const [X, Y] = tp(p, q); pathBox = grow(pathBox, X, Y, 0); } lctx.quadraticCurveTo(a, b, x, y); },
      bezierCurveTo(a, b, c, d, x, y) { segOk = false; curved = true; for (const [p, q] of [[a, b], [c, d], [x, y]]) { const [X, Y] = tp(p, q); pathBox = grow(pathBox, X, Y, 0); } lctx.bezierCurveTo(a, b, c, d, x, y); },
      // (stage 5) A whole circle or ellipse begun on its own (after beginPath or moveTo) is a convex polygon for fill();
      // a part of one is a curve (the layer).
      arc(x, y, r, ...k) { segOk = false; if (!whole(x, y, r, r, 0, k[0], k[1])) curved = true; const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, r * scl()); lctx.arc(x, y, r, ...k); },
      ellipse(x, y, rx, ry, ...k) { segOk = false; if (!whole(x, y, rx, ry, k[0], k[1], k[2])) curved = true; const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, Math.max(rx, ry) * scl()); lctx.ellipse(x, y, rx, ry, ...k); },
      // (ring, R.opt.cut: stroke() draws a rectangle's outline as lines, not a cut-out: campMark)
      rect(x, y, w, h) { segOk = false; { const P = []; for (const [p2, q2] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) P.push(...tp(p2, q2)); if (R.opt.cut) { P.ring = true; P.rect = true; } subs.push(P); last = null; } for (const [p, q] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const [X, Y] = tp(p, q); pathBox = grow(pathBox, X, Y, 0); } lctx.rect(x, y, w, h); },
      fill(...a) {
        // (stage 5) Straight-sided shapes, each convex (walls' faces, prisms, flags), in one colour and a blend WebGL does,
        // not clipped: WebGL triangles in their place in the order, not a cut-out.
        const C = (!a.length || a[0] === 'nonzero') && !curved && subs.length && !clipped ? solid(lctx.fillStyle) : null, b = BLENDS[lctx.globalCompositeOperation];
        if (C && b !== undefined && subs.every(convex)) {
          flush();
          const al = lctx.globalAlpha * C[3];
          // (fan, round 5: two of the fan's triangles a quad, (Pi, P0, Pi+1) and (P0, Pi+2, Pi+1), the quad's own two (0 1 2,
          // 1 3 2), sharing the edge P0 Pi+1; before, each triangle was a quad of its own with its second triangle empty. The
          // same triangles: half the quads for a circle, an ellipse or any polygon of many sides)
          const two = R.opt.fan;
          for (const P of subs) for (let i = 2; i + 3 < P.length; i += two ? 4 : 2) {
            const r = nq(), q = r.q;
            if (two && i + 5 < P.length) { q[0] = P[i]; q[1] = P[i + 1]; q[2] = P[0]; q[3] = P[1]; q[4] = P[i + 2]; q[5] = P[i + 3]; q[6] = P[i + 4]; q[7] = P[i + 5]; }
            else { q[0] = P[0]; q[1] = P[1]; q[2] = P[i]; q[3] = P[i + 1]; q[4] = P[i + 2]; q[5] = P[i + 3]; q[6] = P[i + 2]; q[7] = P[i + 3]; }
            r.a = al; r.b = b; r.d = depth; r.col = C; rec.push(r);
          }
          R.polys = (R.polys || 0) + subs.length;
          return;
        }
        mark(pathBox && [pathBox[0] - 1, pathBox[1] - 1, pathBox[2] + 1, pathBox[3] + 1]); lctx.fill(...a);
      },
      stroke(...a) {
        // (stage 5) Straight lines only, in one colour and a blend WebGL does, not clipped (rain, cables, rally lines):
        // each a thin coloured quad, not a cut-out of the box round them all (rain's was the whole view, every frame).
        // Whole circles and ellipses (whole(): rings of blasts, the fountains' ripples, the walls' stones) as their 24 sides,
        // not a cut-out of the layer: they were most of the layer's area in a big battle zoomed out (2026-11-22).
        // (thin: lines newly drawn here that were cut-outs before, rectangles' outlines and dashes: one thinner than a pixel is
        // drawn a pixel wide at its coverage's alpha, as the canvas's antialiased line looked; the others as they were)
        let thin = false;
        if (!a.length && !segOk && !curved && !clipped && subs.length && subs.every((P) => P.ring)) {
          thin = subs.every((P) => P.rect);
          segs = []; for (const P of subs) { const n = P.length; for (let i = 0; i < n; i += 2) segs.push(P[i], P[i + 1], P[(i + 2) % n], P[(i + 3) % n]); }
          segOk = true;
        }
        const C = !a.length && segOk && !clipped && segs.length ? solid(lctx.strokeStyle) : null, b = BLENDS[lctx.globalCompositeOperation];
        const hw = Math.max(0.5, (lctx.lineWidth || 1) * scl() / 4);   // (half the width)
        // (dashed straight lines, the ramps' yellow edges: cut into their dashes here, as quads; they were cut-outs)
        let dash = lctx.getLineDash();
        if (dash.length && R.opt.cut && C && segs.length <= 4000) { segs = dashSegs(segs, dash, lctx.lineDashOffset || 0, curM()); dash = null; thin = true; }
        if (C && b !== undefined && segs.length <= 16000 && !(dash && dash.length)) {
          flush();
          const hw2 = hw, al = lctx.globalAlpha * C[3] * (thin ? Math.min(1, (lctx.lineWidth || 1) * scl() / 4 / 0.5) : 1);   // (scl: the sum of both axes' scales)
          for (let i = 0; i < segs.length; i += 4) {
            const x0 = segs[i], y0 = segs[i + 1], x1 = segs[i + 2], y1 = segs[i + 3], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * hw, ny = (x1 - x0) / L * hw;
            const r = nq(), q = r.q;
            q[0] = x0 + nx; q[1] = y0 + ny; q[2] = x1 + nx; q[3] = y1 + ny; q[4] = x0 - nx; q[5] = y0 - ny; q[6] = x1 - nx; q[7] = y1 - ny;
            r.a = al; r.b = b; r.d = depth; r.col = C; rec.push(r);
          }
          // Thick lines: their joins and round caps as small round fans, square caps carried on by half the width.
          if (hw > 1.5) {
            const cap = lctx.lineCap, fan = (cx, cy) => { const N = 10; for (let i = 0; i < N; i++) { const t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2; rec.push({ q: [cx, cy, cx + Math.cos(t0) * hw, cy + Math.sin(t0) * hw, cx + Math.cos(t1) * hw, cy + Math.sin(t1) * hw, cx + Math.cos(t1) * hw, cy + Math.sin(t1) * hw], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C }); } };
            for (let i = 0; i < segs.length; i += 4) {
              const joinedBefore = i > 0 && segs[i] === segs[i - 2] && segs[i + 1] === segs[i - 1], joinedAfter = i + 4 < segs.length && segs[i + 2] === segs[i + 4] && segs[i + 3] === segs[i + 5];
              if (joinedAfter) fan(segs[i + 2], segs[i + 3]);
              if (cap === 'round') { if (!joinedBefore) fan(segs[i], segs[i + 1]); if (!joinedAfter) fan(segs[i + 2], segs[i + 3]); }
              else if (cap === 'square') { const x0 = segs[i], y0 = segs[i + 1], x1 = segs[i + 2], y1 = segs[i + 3], L = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / L * hw, dy = (y1 - y0) / L * hw, nx = -dy, ny = dx;
                if (!joinedBefore) rec.push({ q: [x0 - dx + nx, y0 - dy + ny, x0 + nx, y0 + ny, x0 - dx - nx, y0 - dy - ny, x0 - nx, y0 - ny], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C });
                if (!joinedAfter) rec.push({ q: [x1 + nx, y1 + ny, x1 + dx + nx, y1 + dy + ny, x1 - nx, y1 - ny, x1 + dx - nx, y1 + dy - ny], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C }); }
            }
          }
          R.lines = (R.lines || 0) + segs.length / 4;
          return;
        }
        const r = lw(); mark(pathBox && [pathBox[0] - r, pathBox[1] - r, pathBox[2] + r, pathBox[3] + r]); lctx.stroke(...a); },
      // (stage 5) A solid rectangle in a blend WebGL does, not clipped: a coloured quad of its own in the order (no cut-out).
      fillRect(x, y, w, h) {
        const C = clipped ? null : solid(lctx.fillStyle), b = BLENDS[lctx.globalCompositeOperation];
        if (C && b !== undefined && w && h) {
          flush();
          const r = nq(), q = r.q, m = curM();
          if (lctx.upright) { const cx = x + w / 2, cy = y + h / 2, X = m.a * cx + m.c * cy + m.e, Y = m.b * cx + m.d * cy + m.f, hw = Math.abs(w) / 2, hh = Math.abs(h) / 2; q[0] = X - hw; q[1] = Y - hh; q[2] = X + hw; q[3] = Y - hh; q[4] = X - hw; q[5] = Y + hh; q[6] = X + hw; q[7] = Y + hh; }
          else { const x1 = x + w, y1 = y + h; q[0] = m.a * x + m.c * y + m.e; q[1] = m.b * x + m.d * y + m.f; q[2] = m.a * x1 + m.c * y + m.e; q[3] = m.b * x1 + m.d * y + m.f; q[4] = m.a * x + m.c * y1 + m.e; q[5] = m.b * x + m.d * y1 + m.f; q[6] = m.a * x1 + m.c * y1 + m.e; q[7] = m.b * x1 + m.d * y1 + m.f; }
          r.a = lctx.globalAlpha * C[3]; r.b = b; r.d = depth; r.col = C; rec.push(r);
          R.rects = (R.rects || 0) + 1;
          return;
        }
        // A big fill with a gradient (a storm's darkening, a haze) or a soft pattern (the rain's sweeping sheets, art.js
        // drawWeather: a full screen cut out and uploaded every frame was ~3 million px a frame on a PC): drawn at a quarter
        // size into a canvas of its own and stretched up smoothly as one picture, not cut out of the layer at full size.
        const G2 = lctx.fillStyle;
        const soft = (typeof CanvasGradient !== 'undefined' && G2 instanceof CanvasGradient) || (typeof CanvasPattern !== 'undefined' && G2 instanceof CanvasPattern);
        if (!clipped && !lctx.upright && b !== undefined && soft && Math.abs(w * h) * scl() * scl() / 4 > 40000) {
          let bx = null; for (const [p2, q2] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const [X, Y] = tp(p2, q2); bx = grow(bx, X, Y, 0); }
          const X0 = Math.max(0, Math.floor(bx[0])), Y0 = Math.max(0, Math.floor(bx[1])), X1 = Math.min(layer.width, Math.ceil(bx[2])), Y1 = Math.min(layer.height, Math.ceil(bx[3]));
          if (X1 <= X0 || Y1 <= Y0) return;
          flush();
          const Q = 4, cw = Math.ceil((X1 - X0) / Q), ch = Math.ceil((Y1 - Y0) / Q);
          const c = softPool[softN] || (softPool[softN] = mkCanvas(cw, ch)); softN++;
          if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
          const g = c.getContext('2d'), m = curM();
          g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch);
          g.setTransform(m.a / Q, m.b / Q, m.c / Q, m.d / Q, (m.e - X0) / Q, (m.f - Y0) / Q); g.fillStyle = G2; g.fillRect(x, y, w, h);
          c._ver = (c._ver || 0) + 1; c._own = true;
          rec.push({ img: c, q: [X0, Y0, X1, Y0, X0, Y1, X1, Y1], u0: 0, v0: 0, u1: (X1 - X0) / Q / cw, v1: (Y1 - Y0) / Q / ch, a: lctx.globalAlpha, b, d: depth, s: 1 });
          R.softFills = (R.softFills || 0) + 1;
          return;
        }
        box4(x, y, w, h, 1); lctx.fillRect(x, y, w, h);
      },
      save() { clipStack.push(clipped); lctx.save(); },
      restore() { clipped = clipStack.length ? clipStack.pop() : false; mCache = null; lctx.restore(); },
      // (setTransform with six numbers and translate keep the cached matrix themselves: reading it back from the canvas
      // made a new matrix at nearly every picture drawn, a few ms a frame zoomed out over a big battle)
      setTransform(a, b, c, d, e, f) {
        if (arguments.length === 6) { mCache = { a, b, c, d, e, f }; lctx.setTransform(a, b, c, d, e, f); }
        else if (arguments.length === 1 && a && typeof a.a === 'number') { mCache = { a: a.a, b: a.b, c: a.c, d: a.d, e: a.e, f: a.f }; lctx.setTransform(a); }   // (a matrix put back: onHill, drawCliff)
        else { mCache = null; lctx.setTransform(...arguments); }
      },
      // (R.opt.mat, round 4: the matrix the recorder keeps, handed back as it is, not a new DOMMatrix from the canvas at every
      // onHill, blit and the like, thousands a frame. Read only: every hook replaces mCache, never changes it in place. A plain
      // { a..f } when set here: no DOMMatrix methods (art.js's countdown works it out itself).)
      getTransform() { return R.opt.mat ? curM() : lctx.getTransform(); },
      resetTransform() { mCache = null; lctx.resetTransform(); },
      transform(...a) { mCache = null; lctx.transform(...a); },
      translate(x, y) { const m = mCache; if (m) mCache = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e + m.a * x + m.c * y, f: m.f + m.b * x + m.d * y }; lctx.translate(x, y); },
      scale(x, y) { mCache = null; lctx.scale(x, y); },
      rotate(a) { mCache = null; lctx.rotate(a); },
      clip(...a) { clipped = true; lctx.clip(...a); },
      strokeRect(x, y, w, h) { box4(x, y, w, h, lw()); lctx.strokeRect(x, y, w, h); },
      fillText(t, x, y, ...k) { const wd = lctx.measureText(t).width, f = parseFloat(lctx.font) || 12, m = curM(), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; mark([X - wd - 4, Y - f * 1.5, X + wd + 4, Y + f]); lctx.fillText(t, x, y, ...k); },
      strokeText(t, x, y, ...k) { const wd = lctx.measureText(t).width, f = parseFloat(lctx.font) || 12, m = curM(), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; mark([X - wd - 6, Y - f * 1.5, X + wd + 6, Y + f]); lctx.strokeText(t, x, y, ...k); },
      putImageData() { R.unsupported.putImageData = 1; },
    };
    function box4(x, y, w, h, r) {
      if (lctx.upright) { const m = curM(), cx = x + w / 2, cy = y + h / 2, X = m.a * cx + m.c * cy + m.e, Y = m.b * cx + m.d * cy + m.f; mark([X - Math.abs(w) / 2 - r, Y - Math.abs(h) / 2 - r, X + Math.abs(w) / 2 + r, Y + Math.abs(h) / 2 + r]); return; }
      let b = null; for (const [p, q] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const [X, Y] = tp(p, q); b = grow(b, X, Y, r); } mark(b);
    }
    const bound = new Map();   // (the canvas's own methods, bound once a frame, not at every call)
    clipped = false; clipStack.length = 0; mCache = null; segs = []; segOk = true; subs = []; curved = false; last = null;
    return (recG = new Proxy(lctx, {
      get(t, k) { if (k === 'drawImage') return draw; if (k === '_rawDraw') return rawDraw; if (k === '_shear') return shear; if (hooks[k]) return hooks[k]; const x = t[k]; if (typeof x !== 'function') return x; let f = bound.get(k); if (!f) bound.set(k, f = x.bind(t)); return f; },
      set(t, k, val) { t[k] = val; return true; },
    }));
  };
  // The depth of what follows: a viewDepth (tested against the ground), or null: drawn over the ground wherever it is
  // (marks on the ground drawn before the list: tracks, shadows, fog).
  // ---- Drawings kept from frame to frame (2026-12-16, frame benchmark; docs/NOTES.md "Faster drawing for the wide view") ----
  // Some drawings do not change from one frame to the next but were recorded again every frame through the hooks above: a body
  // lying still (each limb a row of pixel squares, each dot a 24-sided shape) and its blood pool once spread (12 ellipses), the
  // bridges' piers and edges, a big fire's glow. R.keep(g, owner, key, fn): the first time (or when key changes), fn draws as
  // before and the quads it made are kept, with the view's top left then. While key stays the same, the kept quads are put in
  // again instead: moved by the camera's pan (whole view pixels: the layer is the view at zoom 1, so the zoom does not matter;
  // the HD frame's scale is in the key), their alpha scaled by globalAlpha now against then (a body fading away), and at the
  // depth set now where they had the depth set then. Kept only when fn made quads alone: no cut-outs of the layer (bits), no
  // units' marks (x), no subpixel units, no pictures that change (_own), not while units2x draws a unit. The same quads in
  // the same order, so nothing looks different. R.opt.keep false (diag.js frame benchmark: the old way): fn every frame.
  // (round 4, 2026-12-16: found: structures' footings and ramps kept (ui.js drawOne); idx: quads as 4 corners and an index
  // buffer, not 6, drawQuads; aref: a picture's atlas place read from the picture, not a WeakMap, atlasFor)
  // (round 5, 2026-12-16: trk: vehicles' tracks kept in groups (look.js tracksKept); fan: a polygon's fan two triangles a quad
  // (fill); imp: kept drawings of many solid shapes drawn once into a page and put in as one quad (impostors, below))
  // (round 6, 2026-12-17: pxl: a body's limbs as a few shapes, not a square every half pixel (art.js pxLine); bpool: a body
  // kept while its pool spreads, the pool kept to a quarter of a pixel (art.js drawEffect 'ragdoll'); sides: small circles and
  // ellipses with fewer sides (whole))
  // (round 7, 2026-12-17: shr: the fog over the raised ground kept in blocks (ui.js shroudKept); kres: a kept quad's place in
  // its atlas read back, not found again every frame (drawRec))
  // (round 8, 2026-12-17: shrm: the fog's chunks on one plane drawn as one quad, and each fog block kept by its own explored
  // cells (ui.js shroudKept); inst: each quad one instance of P2i (drawQuadsI))
  R.opt = { keep: true, tree: true, text: true, pool: true, cut: true, found: true, idx: true, aref: true, mat: true, am: true, trk: true, fan: true, imp: false, pxl: true, bpool: true, sides: true, shr: true, kres: false, shrm: true, inst: false };   // inst off by default (Taylor, 2026-12-17: no gain in round 8; GLR.opt.inst = true to try it)   // kres off by default (Taylor, 2026-12-17: no gain in round 7; GLR.opt.kres = true to try it)   // imp off by default (Taylor, 2026-12-16: no net gain in round 5b; GLR.opt.imp = true to try it)
  R.recN = () => rec ? rec.length : 0;
  R.recOn = (g) => !!rec && g === recG;   // (g records into WebGL now: look.js tracksKept)
  let recG = null;
  const KEPT = new WeakMap();
  const keepable = (r) => r.atlas === undefined && !r.x && !r.fractional && !(r.img && r.img._own && !r.img._keepOk);   // (_keepOk: a picture that changes, kept only by a caller whose key follows it: ui.js shroudKept)
  const keepCopy = (r) => ({ img: r.img, q: r.q.slice(), u0: r.u0, v0: r.v0, u1: r.u1, v1: r.v1, a: r.a, b: r.b, d: r.d, col: r.col, s: r.s });
  // ---- Impostors (R.opt.imp, round 5 of the faster drawing, 2026-12-16) ----
  // A kept drawing made of many solid-coloured shapes (a body lying still: limbs as rows of pixel squares; a track group,
  // look.js tracksKept), drawn into a page of its own (impPage, a framebuffer texture) once, at the frame's scale RS, and then
  // put in as one quad of that page instead of its hundreds: the quads still in the same order, at the same depth, laid over
  // what is under them (source-over) as one: the same pixels, as the page's texels line up with the frame's (the camera pans in
  // whole view pixels, the page is drawn at RS, sampled to the nearest texel). Only for drawings that are all solid colours,
  // source-over, one depth and smooth sampling off; while the drawing's alpha is the one it was kept at (a body fading is put in
  // quad by quad: overlapping squares faded one by one darken where they overlap). Made at the start of the frame's hand-over
  // (listEnd, at most IMP_PER_FRAME a frame), used from the next frame. Forgotten with the kept drawing (a new key: a new entry;
  // KEPT is a WeakMap), when the frame's scale changes (I.rs), and all at once when the page is full (impGen: the page emptied).
  const IMP_MIN = 48, IMP_COVER = 0.2, IMP_WIPE_MS = 2000, IMP_PER_FRAME = 40, IMP_PAGE = typeof GROUND_ROOMY !== 'undefined' && !GROUND_ROOMY ? 1024 : 2048;
  let impPage = null, impGen = 0, impQ = [], impWiped = 0;
  // The page emptied when full, at a frame's start (R.listBegin: before any impostor is put in that frame's list), at most once
  // every IMP_WIPE_MS (until then no new impostors: those drawings go quad by quad, as without).
  function impWipe() {
    const P = impPage;
    if (!P || !P.full || performance.now() - impWiped < IMP_WIPE_MS) return;
    impGen++; P.x = 0; P.y = 0; P.h = 0; P.full = false; P.wipe = true; impWiped = performance.now(); R.impWipes = (R.impWipes || 0) + 1;
  }
  R.impStats = () => ({ gen: impGen, page: impPage ? IMP_PAGE : 0, used: impPage ? impPage.y + impPage.h : 0 });
  function impCheck(e) {
    const Q = e.q;
    if (Q.length < IMP_MIN) return e;
    const d = Q[0].d;
    let cover = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of Q) {
      if (r.b !== 0 || r.s || r.d !== d || (!r.col && !r.img)) return e;
      const q = r.q;
      for (let i = 0; i < 8; i += 2) { if (q[i] < x0) x0 = q[i]; if (q[i] > x1) x1 = q[i]; if (q[i + 1] < y0) y0 = q[i + 1]; if (q[i + 1] > y1) y1 = q[i + 1]; }
      // (the area the quad's two triangles (0 1 2, 1 3 2) cover, overlaps counted twice: what the drawing fills, however many quads)
      cover += Math.abs((q[2] - q[0]) * (q[5] - q[1]) - (q[4] - q[0]) * (q[3] - q[1])) / 2 + Math.abs((q[6] - q[2]) * (q[5] - q[3]) - (q[4] - q[2]) * (q[7] - q[3])) / 2;
    }
    if (!(x1 > x0 && y1 > y0)) return e;
    // Only dense drawings: what the quads fill at least IMP_COVER of their box (bodies, pools, bridges, wheels), not a few lines over a
    // wide box (a track group), which would fill the page for little. (Measured on the area filled, not on the number of quads: a
    // count halved by R.opt.fan left the bridges out, round 5 on Taylor's PC.)
    if (cover < IMP_COVER * (x1 - x0) * (y1 - y0)) return e;
    e.impOk = true; e.qd = d; e.box = [x0, y0, x1, y1];
    return e;
  }
  function impMake() {
    if (!impQ.length) return;
    const list = impQ; impQ = [];
    if (!R.opt.imp) return;
    if (!impPage) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, IMP_PAGE, IMP_PAGE);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      impPage = { t, f, x: 0, y: 0, h: 0, wipe: true };
    }
    if (!R.white) { R.white = texFrom(null); gl.bindTexture(gl.TEXTURE_2D, R.white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, impPage.f); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    useP2(); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    gl.uniform1i(loc2.uTex, 0); gl.activeTexture(gl.TEXTURE0);
    if (impPage.wipe) { gl.viewport(0, 0, IMP_PAGE, IMP_PAGE); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); impPage.wipe = false; }
    for (const e of list) {
      if (impPage.full) break;
      if (e.imp && e.imp.gen === impGen && e.imp.rs === RS) continue;
      const [bx0, by0, bx1, by1] = e.box, X0 = Math.floor(bx0 * RS) - 1, Y0 = Math.floor(by0 * RS) - 1, W = Math.ceil(bx1 * RS) + 1 - X0, H = Math.ceil(by1 * RS) + 1 - Y0;
      if (W > IMP_PAGE || H > IMP_PAGE / 2) { e.impOk = false; continue; }
      // The drawing's quads moved to the page's corner (in view px: X0 / RS, Y0 / RS at the region's top left), drawn into it
      // as drawRec would draw them into the frame (no depth: one depth for all), upside down as the frame is.
      // Pictures: from their atlas place or own texture, as drawRec puts them; only those without a normal map (one with a
      // normal map lights its own way: drawn quad by quad), and only once that is known (withNormal works them out a few a frame).
      let wait = false, own = false;
      const ox = X0 / RS, oy = Y0 / RS, quads = e.q.map((r) => {
        const o = { q: [r.q[0] - ox, r.q[1] - oy, r.q[2] - ox, r.q[3] - oy, r.q[4] - ox, r.q[5] - oy, r.q[6] - ox, r.q[7] - oy], u0: 0.5, v0: 0.5, u1: 0.5, v1: 0.5, d: 0, a: r.a, b: 0, col: r.col, s: 0, tex: R.white, ntex: null };
        if (r.col) return o;
        const img = r.img, A = atlasFor(img);
        if (A) {
          withNormal(img, A);
          if (!A.n) wait = true; else if (!A.none) own = true;
          const iw = img.width, ih = img.height;
          o.tex = atl[A.a].t; o.u0 = (A.x + r.u0 * iw) / ATL; o.u1 = (A.x + r.u1 * iw) / ATL; o.v0 = (A.y + r.v0 * ih) / ATL; o.v1 = (A.y + r.v1 * ih) / ATL;
        } else { o.tex = spriteTex(img); o.u0 = r.u0; o.u1 = r.u1; o.v0 = r.v0; o.v1 = r.v1; }
        return o;
      });
      if (own) { e.impOk = false; continue; }
      if (wait) continue;
      const P = impPage;
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.f);   // (atlasFor may have bound another)
      if (P.x + W > IMP_PAGE) { P.y += P.h + 1; P.x = 0; P.h = 0; }
      if (P.y + H > IMP_PAGE) { P.full = true; break; }   // (full: emptied at the next frame's start, impWipe; not now: this frame's list already holds impostors of it)
      const px = P.x, py = P.y;
      P.x += W + 1; P.h = Math.max(P.h, H);
      gl.viewport(px, py, W, H); gl.uniform2f(loc2.uSize, W / RS, H / RS);
      drawQuads(quads, false);
      e.imp = { gen: impGen, rs: RS, x0: ox, y0: oy, x1: ox + W / RS, y1: oy + H / RS, u0: px / IMP_PAGE, u1: (px + W) / IMP_PAGE, v0: (py + H) / IMP_PAGE, v1: py / IMP_PAGE };
      R.impMade = (R.impMade || 0) + 1;
    }
  }
  R.keep = (g, owner, key, fn) => {
    if (!rec || g !== recG || !R.opt.keep || key == null || u2on || !owner) { fn(); return; }
    const ga = lctx.globalAlpha, vx = R.viewX, vy = R.viewY, k = key + '|' + (typeof FRAME_ART !== 'undefined' ? FRAME_ART : 1);
    const e = KEPT.get(owner);
    flush();
    if (e && e.k === k && ga > 0) {
      const dx = e.vx - vx, dy = e.vy - vy, f = ga / e.ga, d0 = e.d;
      const I = e.imp;
      if (I && I.gen === impGen && I.rs === RS && f === 1 && R.opt.imp && R.ufxOk) {   // (ufxOk: the main list, drawn at RS; not what goes over the light)
   // (one quad: the group's picture, impostors below)
        const o = nq(), q = o.q, x0 = I.x0 + dx, y0 = I.y0 + dy, x1 = I.x1 + dx, y1 = I.y1 + dy;
        q[0] = x0; q[1] = y0; q[2] = x1; q[3] = y0; q[4] = x0; q[5] = y1; q[6] = x1; q[7] = y1;
        o.glt = impPage.t; o.u0 = I.u0; o.u1 = I.u1; o.v0 = I.v0; o.v1 = I.v1; o.a = 1; o.b = 0; o.d = e.qd === d0 ? depth : e.qd;
        rec.push(o);
        R.kept = (R.kept || 0) + e.q.length; R.impUsed = (R.impUsed || 0) + 1;
        if (e.dEnd !== e.d) depth = e.dEnd;
        return;
      }
      if (e.impOk && R.opt.imp && R.ufxOk && f === 1 && impQ.length < IMP_PER_FRAME && !impQ.includes(e)) impQ.push(e);
      for (const r of e.q) {
        const Q = r.q;
        const o = nq(), q = o.q;
        q[0] = Q[0] + dx; q[1] = Q[1] + dy; q[2] = Q[2] + dx; q[3] = Q[3] + dy; q[4] = Q[4] + dx; q[5] = Q[5] + dy; q[6] = Q[6] + dx; q[7] = Q[7] + dy;
        o.img = r.img; o.u0 = r.u0; o.v0 = r.v0; o.u1 = r.u1; o.v1 = r.v1; o.a = f === 1 ? r.a : r.a * f; o.b = r.b; o.d = r.d === d0 ? depth : r.d; o.col = r.col; o.s = r.s; o.src = r;
        rec.push(o);
      }
      R.kept = (R.kept || 0) + e.q.length;
      if (e.dEnd !== e.d) depth = e.dEnd;   // (fn left another depth set (drawRamp): set it again, as fn would have)
      return;
    }
    const n0 = rec.length, bits0 = R.bits || 0, d0 = depth;
    fn();
    flush();
    const made = rec.slice(n0);
    if (ga > 0 && made.length && (R.bits || 0) === bits0 && made.every(keepable)) KEPT.set(owner, impCheck({ k, vx, vy, ga, d: d0, dEnd: depth, q: made.map(keepCopy) }));
    else KEPT.delete(owner);
  };
  R.listDepth = (d) => { if (!rec) return; flush(); depth = d === null ? -1 : 1 - 2 * (d + DPAD) / (2 * WORLD + 2 * DPAD); };
  // Draws the recorded quads (into the bound framebuffer: the scene's, tested against the ground's depth; or the canvas,
  // without depth, for what goes over the light pass).
  let drawK = 0;   // (units2x: the over pass drawn into the units' layer, at its scale)
  function drawRec(useDepth, only) {
    useP2(); gl.viewport(0, 0, FW * (drawK || RS), FH * (drawK || RS));
    if (useDepth) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); } else gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false); gl.enable(gl.BLEND);
    gl.uniform2f(loc2.uSize, FW, FH); gl.uniform1i(loc2.uTex, 0); gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const a of atlases) if (a.used) {   // this frame's bits, uploaded once
      if (!a.t) { a.t = gl.createTexture(); whiteAt.set(a.t, [(ATLAS - 0.5) / ATLAS, 0.5 / ATLAS]); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, ATLAS, ATLAS); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
      const uh = Math.min(ATLAS, a.h || ATLAS);   // (stage 5: only the rows in use, not the whole 1024 px square)
      gl.bindTexture(gl.TEXTURE_2D, a.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ATLAS, uh, gl.RGBA, gl.UNSIGNED_BYTE, a.c);
      R.bitRows = (R.bitRows || 0) + uh;
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    nrmSpend = 0;
    // Where each quad's picture is: an atlas (with its normal map), a texture of its own, or this frame's bits.
    let prev = null;
    const tRes = performance.now();   // (round 5: the hand-over timed in parts for the frame benchmark: drawParts gRes, gFill, gCall, gLit)
    if (useDepth) R.ufxTeams = [0, 0, 0, 0, 0, 0, 0, 0];   // (units' own pictures drawn this frame, by team: tests)
    for (const r of rec) {
      if (r.glt) { r.tex = r.glt; prev = r; continue; }   // (an impostor: its page)
      if (r.x && useDepth && !(r.x.edge & 4)) R.ufxTeams[r.x.team & 7]++;
      if (r.col && prev && whiteAt.has(prev.tex) && !prev.s) { const w2 = whiteAt.get(prev.tex); r.tex = prev.tex; r.ntex = prev.ntex; r.u0 = r.u1 = w2[0]; r.v0 = r.v1 = w2[1]; prev = r; continue; }
      prev = r;
      if (r.atlas !== undefined) { r.tex = atlases[r.atlas].t; continue; }
      if (r.col) { if (!R.white) { R.white = texFrom(null); gl.bindTexture(gl.TEXTURE_2D, R.white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); } r.tex = R.white; continue; }
      const sr = r.src;
      if (sr && sr.re && R.opt.kres && !capImgs) {   // (round 7, kres: a kept quad's place in its atlas as worked out the frame before)
        const E = sr.re, A = atl[E.a];
        if (A && A.gen === E.gen && r.img._ae === E && E.w === r.img.width && E.h === r.img.height) { A.used = S.frame; r.tex = A.t; r.ntex = A.n; r.u0 = sr.ru0; r.u1 = sr.ru1; r.v0 = sr.rv0; r.v1 = sr.rv1; continue; }
        sr.re = null;
      }
      const e = atlasFor(r.img);
      if (capImgs && e) capImgs.add(r.img);
      if (e) {
        withNormal(r.img, e);
        const iw = r.img.width, ih = r.img.height;
        r.tex = atl[e.a].t; r.ntex = atl[e.a].n;
        r.u0 = (e.x + r.u0 * iw) / ATL; r.u1 = (e.x + r.u1 * iw) / ATL; r.v0 = (e.y + r.v0 * ih) / ATL; r.v1 = (e.y + r.v1 * ih) / ATL;
        // (kres: a kept quad (no unit's marks, never subpixel: gl.js keepable) remembers its place once its normal map is settled,
        // so the next frames read it back instead of finding the place and working out its corners again: R.keep's replays are
        // most of a big battle's quads)
        if (r.src && e.n && R.opt.kres && !r.fractional && !r.x) { const sr = r.src; sr.re = e; sr.ru0 = r.u0; sr.ru1 = r.u1; sr.rv0 = r.v0; sr.rv1 = r.v1; }
        const Q = r.q;
        if (r.fractional) {
          if (!r.x) r.x = UNITVIS.plainSharp;
          else if (!(r.x.edge & 2)) r.x = UNITVIS.fxFor(r.x.team, r.x.edge & 1, true);
        }
        if ((r.fractional || (r.x && (r.x.edge & 1))) && Q[1] === Q[3] && Q[0] === Q[4] && r.u1 > r.u0) {
          // Leave a texel of room for partial coverage and outlines. The atlas keeps a clear ring around each picture.
          const dx = (Q[2] - Q[0]) / ((r.u1 - r.u0) * ATL), dy = (Q[5] - Q[1]) / ((r.v1 - r.v0) * ATL);
          r.q = [Q[0] - dx, Q[1] - dy, Q[2] + dx, Q[3] - dy, Q[4] - dx, Q[5] + dy, Q[6] + dx, Q[7] + dy];
          // (the texture range grows by 1/32 texel less than the quad, so a pixel centre lying exactly on the quad's edge still
          // reads inside the clear ring: ?gl=ringprobe found one 3 texels out, HD at zoom 1, before this)
          const G1 = (r.fractional && !(r.x.edge & 1) ? 1 : 1 - 1 / 32) / ATL;
          r.u0 -= G1; r.u1 += G1; r.v0 -= G1; r.v1 += G1;
        }
      } else {
        // A picture with its own texture has no clear ring. Keep its original snapped placement.
        if (r.fractional) {
          const Q = r.q, dx = rnd(Q[0]) - Q[0], dy = rnd(Q[1]) - Q[1];
          for (let i = 0; i < Q.length; i += 2) { Q[i] += dx; Q[i + 1] += dy; }
        }
        r.tex = spriteTex(r.img);
        if (r.x && (r.x.edge & 1)) { const f = r.x.edge & 6, i = r.x.team * 8 + f; r.x = UFX_NOEDGE[i] || (UFX_NOEDGE[i] = { team: r.x.team, edge: f }); }
      }
    }
    if (typeof drawParts === 'object') drawParts.gRes += performance.now() - tRes;
    if (useDepth) unitUniforms();
    const list = only || rec, calls = drawQuads(list, true);
    gl.bindSampler(0, null);
    R.calls += calls; R.quads += list.length;
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  }
  // Unit visibility (art.js UNITVIS): set once a frame. Night: the lift is raised so that where no light falls, what the
  // night's darkness leaves of a unit is at least P.night of its daytime brightness (at most 2.2x).
  const UFX_NOEDGE = [], teamC = new Float32Array(24);
  function unitUniforms() {
    const P = typeof UNITVIS !== 'undefined' ? UNITVIS.P : null;
    if (!P) return;
    let lift = P.lum;
    if (P.night > 0 && typeof dayNight === 'function' && G) {
      const n = dayNight(G.t).night, A = n > 0 && typeof nightStyle === 'function' ? nightStyle().a * n : 0;
      if (A > 0) lift = Math.max(lift, Math.min(2.2, P.night / Math.max(0.05, 1 - A)));
    }
    gl.uniform4f(loc2.uU, lift, P.sat, P.tlum, 0); gl.uniform1f(loc2.uUEdge, P.edge); gl.uniform1f(loc2.uProbe, RING_PROBE ? 1 : 0);
    if (G && G.teams) for (let i = 0; i < 8; i++) { const t = G.teams[i], c = t && t.pal ? t.pal.light : '#ffffff', v = parseInt(c.slice(1), 16); teamC[i * 3] = (v >> 16) / 255; teamC[i * 3 + 1] = ((v >> 8) & 255) / 255; teamC[i * 3 + 2] = (v & 255) / 255; }
    gl.uniform3fv(loc2.uTeamC, teamC);
  }
  // Quads ({ q, u0..v1, d, a, b, tex, ntex, s }) in runs of the same texture, blend and sampling; P2 in use. Returns the calls.
  const VQ = 54;   // floats a quad: 6 corners of position, uv, depth, alpha, colour
  let qbuf = new Float32Array(VQ * 512);
  let vcap = 0;   // (floats vbuf2 holds)
  // (R.opt.idx, round 4: each quad as its 4 corners, 36 floats, and a fixed index buffer for its two triangles (0 1 2, 1 3 2),
  // instead of 6 corners, 54 floats: a third less written and uploaded every frame, the same triangles in the same order)
  let ibuf = null, icap = 0;
  function quadIndex(n) {
    if (n <= icap) return;
    icap = Math.max(n, Math.ceil(icap * 1.5), 4096);
    const ix = new Uint32Array(icap * 6);
    for (let i = 0, o = 0; i < icap; i++, o += 6) { const b = i * 4; ix[o] = b; ix[o + 1] = b + 1; ix[o + 2] = b + 2; ix[o + 3] = b + 1; ix[o + 4] = b + 3; ix[o + 5] = b + 2; }
    if (!ibuf) ibuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  }
  // (round 8, R.opt.inst: P2i in use (useP2): each quad one instance, IQ floats, drawn in the same runs)
  const IQ = 17;
  let ibufI = new Float32Array(IQ * 1024);
  const INST_ATTR = [['aQ0', 4, 0], ['aQ1', 4, 16], ['aR', 4, 32], ['aDA', 2, 48], ['aC', 3, 56]];
  function drawQuadsI(list, normals) {
    const tF = performance.now();
    if (ibufI.length < list.length * IQ) ibufI = new Float32Array(Math.ceil(list.length * 1.5) * IQ);
    const f = ibufI;
    let o = 0;
    for (let j = 0, n = list.length; j < n; j++) {
      const r = list[j], Q = r.q, C = r.col, X = r.x;
      f[o] = Q[0]; f[o + 1] = Q[1]; f[o + 2] = Q[2]; f[o + 3] = Q[3]; f[o + 4] = Q[4]; f[o + 5] = Q[5]; f[o + 6] = Q[6]; f[o + 7] = Q[7];
      f[o + 8] = r.u0; f[o + 9] = r.v0; f[o + 10] = r.u1; f[o + 11] = r.v1; f[o + 12] = r.d; f[o + 13] = r.a;
      f[o + 14] = C ? C[0] : X ? -1 : 1; f[o + 15] = C ? C[1] : X ? Math.min(7, X.team) : 1; f[o + 16] = C ? C[2] : X ? X.edge : 1;
      o += IQ;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf2);
    if (vcap < o) { vcap = Math.max(o, f.length); gl.bufferData(gl.ARRAY_BUFFER, vcap * 4, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, o);
    const tC = performance.now(), L = loc2;
    gl.bindBuffer(gl.ARRAY_BUFFER, kbuf); gl.enableVertexAttribArray(L.aK); gl.vertexAttribPointer(L.aK, 1, gl.FLOAT, false, 4, 0); gl.vertexAttribDivisor(L.aK, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf2);
    const point = (start) => { for (const [n, k, off] of INST_ATTR) gl.vertexAttribPointer(L[n], k, gl.FLOAT, false, IQ * 4, start * IQ * 4 + off); };
    for (const [n] of INST_ATTR) { gl.enableVertexAttribArray(L[n]); gl.vertexAttribDivisor(L[n], 1); }
    point(0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kix);
    gl.uniform1i(L.uNrm, 1); gl.uniform1f(L.uShowN, normals && SHOW_N ? 1 : 0);
    if (!R.linS) { R.linS = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(R.linS, k, gl.LINEAR); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    const BF = [[gl.ONE, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE], [gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE_MINUS_SRC_COLOR], [gl.ZERO, gl.ONE_MINUS_SRC_ALPHA]];
    let start = 0, calls = 0, cS = -1, cB = -2, cO = -1, cN, cHN = -1, cT;
    for (let i = 1; i <= list.length; i++) {
      const a = list[start], r = list[i];
      if (r && r.tex === a.tex && r.b === a.b && r.ntex === a.ntex && (r.s | 0) === (a.s | 0)) continue;
      const s1 = a.s ? 1 : 0, ov = (a.b === 0 || a.b === 4) && normals ? 1 : 0, nt = (normals && a.ntex) || R.none, hn = normals && a.ntex ? 1 : 0;
      if (s1 !== cS) { gl.bindSampler(0, s1 ? R.linS : null); cS = s1; }
      if (a.b >= 0 && a.b !== cB) { gl.blendFunc(BF[a.b][0], BF[a.b][1]); cB = a.b; }
      if (ov !== cO) { gl.uniform1f(L.uOver, ov); cO = ov; }
      if (nt !== cN) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, nt); gl.activeTexture(gl.TEXTURE0); cN = nt; }
      if (hn !== cHN) { gl.uniform1f(L.uHasN, hn); cHN = hn; }
      if (a.tex !== cT) { gl.bindTexture(gl.TEXTURE_2D, a.tex); cT = a.tex; }
      if (baseInst) baseInst.drawElementsInstancedBaseVertexBaseInstanceWEBGL(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, i - start, 0, start);
      else { point(start); gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, i - start); }
      calls++;
      start = i;
    }
    gl.bindSampler(0, null);
    for (const [n] of INST_ATTR) gl.vertexAttribDivisor(L[n], 0);   // (the divisor belongs to the attribute's slot, which other programs use too)
    if (typeof drawParts === 'object') { const t = performance.now(); drawParts.gFill += tC - tF; drawParts.gCall += t - tC; }
    return calls;
  }
  function drawQuads(list, normals) {
    if (loc2 && loc2.inst) return drawQuadsI(list, normals);
    const tF = performance.now();
    if (qbuf.length < list.length * VQ) qbuf = new Float32Array(Math.ceil(list.length * 1.5) * VQ);   // (kept from frame to frame)
    const f = qbuf, idx = R.opt.idx;
    let o = 0;
    if (idx) for (let j = 0, n = list.length; j < n; j++) {
      const r = list[j], Q = r.q, d = r.d, a = r.a, C = r.col, X = r.x, cr = C ? C[0] : X ? -1 : 1, cg = C ? C[1] : X ? Math.min(7, X.team) : 1, cb = C ? C[2] : X ? X.edge : 1;
      const u0 = r.u0, v0 = r.v0, u1 = r.u1, v1 = r.v1;
      f[o] = Q[0]; f[o + 1] = Q[1]; f[o + 2] = u0; f[o + 3] = v0; f[o + 4] = d; f[o + 5] = a; f[o + 6] = cr; f[o + 7] = cg; f[o + 8] = cb;
      f[o + 9] = Q[2]; f[o + 10] = Q[3]; f[o + 11] = u1; f[o + 12] = v0; f[o + 13] = d; f[o + 14] = a; f[o + 15] = cr; f[o + 16] = cg; f[o + 17] = cb;
      f[o + 18] = Q[4]; f[o + 19] = Q[5]; f[o + 20] = u0; f[o + 21] = v1; f[o + 22] = d; f[o + 23] = a; f[o + 24] = cr; f[o + 25] = cg; f[o + 26] = cb;
      f[o + 27] = Q[6]; f[o + 28] = Q[7]; f[o + 29] = u1; f[o + 30] = v1; f[o + 31] = d; f[o + 32] = a; f[o + 33] = cr; f[o + 34] = cg; f[o + 35] = cb;
      o += 36;
    }
    else for (let j = 0, n = list.length; j < n; j++) {   // (written out in full: a closure per quad cost a good part of this loop)
      const r = list[j], Q = r.q, d = r.d, a = r.a, C = r.col, X = r.x, cr = C ? C[0] : X ? -1 : 1, cg = C ? C[1] : X ? Math.min(7, X.team) : 1, cb = C ? C[2] : X ? X.edge : 1;
      const u0 = r.u0, v0 = r.v0, u1 = r.u1, v1 = r.v1;
      f[o] = Q[0]; f[o + 1] = Q[1]; f[o + 2] = u0; f[o + 3] = v0; f[o + 4] = d; f[o + 5] = a; f[o + 6] = cr; f[o + 7] = cg; f[o + 8] = cb;
      f[o + 9] = Q[2]; f[o + 10] = Q[3]; f[o + 11] = u1; f[o + 12] = v0; f[o + 13] = d; f[o + 14] = a; f[o + 15] = cr; f[o + 16] = cg; f[o + 17] = cb;
      f[o + 18] = Q[4]; f[o + 19] = Q[5]; f[o + 20] = u0; f[o + 21] = v1; f[o + 22] = d; f[o + 23] = a; f[o + 24] = cr; f[o + 25] = cg; f[o + 26] = cb;
      f[o + 27] = Q[2]; f[o + 28] = Q[3]; f[o + 29] = u1; f[o + 30] = v0; f[o + 31] = d; f[o + 32] = a; f[o + 33] = cr; f[o + 34] = cg; f[o + 35] = cb;
      f[o + 36] = Q[6]; f[o + 37] = Q[7]; f[o + 38] = u1; f[o + 39] = v1; f[o + 40] = d; f[o + 41] = a; f[o + 42] = cr; f[o + 43] = cg; f[o + 44] = cb;
      f[o + 45] = Q[4]; f[o + 46] = Q[5]; f[o + 47] = u0; f[o + 48] = v1; f[o + 49] = d; f[o + 50] = a; f[o + 51] = cr; f[o + 52] = cg; f[o + 53] = cb;
      o += 54;
    }
    // (the buffer's storage made once and grown, filled with bufferSubData: making it again every call, several times a
    // frame, grew the page's memory; see meshOf)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf2);
    if (vcap < o) { vcap = Math.max(o, f.length); gl.bufferData(gl.ARRAY_BUFFER, vcap * 4, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, o);
    const tC = performance.now();
    for (const n of ['aP', 'aUV', 'aD', 'aA', 'aC']) gl.enableVertexAttribArray(loc2[n]);
    if (idx) { quadIndex(list.length); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf); }
    gl.vertexAttribPointer(loc2.aP, 2, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(loc2.aUV, 2, gl.FLOAT, false, 36, 8); gl.vertexAttribPointer(loc2.aD, 1, gl.FLOAT, false, 36, 16); gl.vertexAttribPointer(loc2.aA, 1, gl.FLOAT, false, 36, 20); gl.vertexAttribPointer(loc2.aC, 3, gl.FLOAT, false, 36, 24);
    gl.uniform1i(loc2.uNrm, 1); gl.uniform1f(loc2.uShowN, normals && SHOW_N ? 1 : 0);
    if (!R.linS) { R.linS = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(R.linS, k, gl.LINEAR); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    const BF = [[gl.ONE, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE], [gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE_MINUS_SRC_COLOR], [gl.ZERO, gl.ONE_MINUS_SRC_ALPHA]];   // (4: units2x's eraser)
    let start = 0, calls = 0;
    // Each piece of state set only when it changes from the run before (a few hundred runs a frame in a big battle; most
    // of them differ only in the texture).
    let cS = -1, cB = -2, cO = -1, cN, cHN = -1, cT;
    for (let i = 1; i <= list.length; i++) {   // runs of the same texture and blend in one call
      const a = list[start], r = list[i];
      if (r && r.tex === a.tex && r.b === a.b && r.ntex === a.ntex && (r.s | 0) === (a.s | 0)) continue;
      const s1 = a.s ? 1 : 0, ov = (a.b === 0 || a.b === 4) && normals ? 1 : 0, nt = (normals && a.ntex) || R.none, hn = normals && a.ntex ? 1 : 0;
      if (s1 !== cS) { gl.bindSampler(0, s1 ? R.linS : null); cS = s1; }
      if (a.b >= 0 && a.b !== cB) { gl.blendFunc(BF[a.b][0], BF[a.b][1]); cB = a.b; }   // (-1: the blend set by the caller)
      if (ov !== cO) { gl.uniform1f(loc2.uOver, ov); cO = ov; }
      if (nt !== cN) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, nt); gl.activeTexture(gl.TEXTURE0); cN = nt; }
      if (hn !== cHN) { gl.uniform1f(loc2.uHasN, hn); cHN = hn; }
      if (a.tex !== cT) { gl.bindTexture(gl.TEXTURE_2D, a.tex); cT = a.tex; }
      if (idx) gl.drawElements(gl.TRIANGLES, (i - start) * 6, gl.UNSIGNED_INT, start * 24); else gl.drawArrays(gl.TRIANGLES, start * 6, (i - start) * 6);
      calls++;
      start = i;
    }
    gl.bindSampler(0, null);
    if (typeof drawParts === 'object') { const t = performance.now(); drawParts.gFill += tC - tF; drawParts.gCall += t - tC; }
    return calls;
  }
  // ---- Stage 4: the light pass -------------------------------------------------------------------------------------
  // The ground and the pictures are drawn into the scene's framebuffer: its colour, and a second layer with the pictures'
  // normals (from the normal atlases; none on the ground and on pictures not from a voxel model). The light pass then
  // draws the scene into the canvas lit as the 2D renderer lit the screen after it (look.js drawLook: the map's mood,
  // the low sun's gradient, haze, cloud shadows, the shade with holes where things glow, the glow, the pools, the
  // vignette; art.js drawNight: dusk's amber, the darkness with holes, the warm light), from the same light lists
  // (lookDayLights, nightLights), splatted into half-size buffers with the same pictures as in 2D:
  //   0 holes (red: drawLook's shade, green: the night's darkness: each light takes its share away, as destination-out),
  //   1 glow (MAX: each spot as bright as its brightest light, so overlapping blasts never pile up into white: owner),
  //   2 the night's warm light (added), 3 the pools' colour by day (screened).
  // New with WebGL: where a picture has a normal map, its side facing a light gets more of it and its far side less: the
  // light's direction at a pixel is read from the slope of the light buffers (brighter toward the light), and the light
  // it gets is scaled by how much the surface faces that way (GLR.nrmK: how strongly; 0 lights flat, as 2D; ?gl=flatlight). Defences give off no light (the lists).
  // Then what goes over the light (lamps, beacons, navigation lights, searchlights, the pools by night, the storm's
  // darkening, rain and snow, lightning) is recorded through the same stand-in (L.over) and drawn on top.
  R.nrmK = /[?&]gl=flatlight\b/.test(q) ? 0 : 0.85;
  let SC = null, LB = null, P3 = null, loc3 = null, tri = null, cloudT = null;
  function sceneFb(w, h) {
    if (!SC || SC.w !== w || SC.h !== h) {
      if (SC) { gl.deleteTexture(SC.c); gl.deleteTexture(SC.n); gl.deleteRenderbuffer(SC.d); gl.deleteFramebuffer(SC.f); }
      const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
      SC = { w, h, c: mk(), n: mk(), d: gl.createRenderbuffer(), f: gl.createFramebuffer() };
      gl.bindRenderbuffer(gl.RENDERBUFFER, SC.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, SC.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, SC.c, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, SC.n, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, SC.d);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, SC.f); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }
  function lightBufs(w, h) {
    if (LB && LB.w === w && LB.h === h) return LB;
    if (LB) for (const b of LB.b) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); }
    LB = { w, h, b: [0, 1, 2, 3].map(() => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);   // (stretched up smoothly, as in 2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f };
    }) };
    return LB;
  }
  const VS3 = `#version 300 es
in vec2 aQ; void main() { gl_Position = vec4(aQ, 0.0, 1.0); }`;
  const FS3 = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D uScene, uNrm, uSh, uGlow, uWarm, uPool, uCloud;
uniform vec2 uSize, uOrg, uCam, uScr, uHalf;
uniform float uLook, uSat, uGlowK, uCloudK, uWarmK, uNight, uT, uNrmK;
uniform float uSunK, uSunSt, uGroundSt, uHD, uHS, uAmb, uRS, uLayer; uniform vec3 uBakeL, uSunL, uSunC; uniform vec2 uRot, uSunG;
uniform vec3 uGrade; uniform vec4 uNightC; uniform vec4 uSun, uShade, uHaze, uTint, uVig;
float sl(float b, float s) { float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b); return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b); }
float lightAt(vec2 uv) { vec4 h = texture(uSh, uv); return (1.0 - h.r) + (1.0 - h.g) + dot(texture(uGlow, uv).rgb + texture(uWarm, uv).rgb, vec3(0.333)); }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize, P = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uRS;   // (P: view pixels)
  vec4 sc = texture(uScene, uv);
  if (uLayer > 0.5 && sc.a < 0.004) { o = vec4(0.0); return; }   // (units2x's layer: nothing here)
  vec3 c = uLayer > 0.5 ? sc.rgb / sc.a : sc.rgb;
  float nf = 1.0;   // how much this pixel's surface faces the light here (1: flat, as 2D)
  vec4 nn = texture(uNrm, uv);
  if (uSunK > 0.0 && nn.a > 0.5 && nn.r + nn.g > 0.01) {   // (rg 0: a picture with no normal map, left as it is)   // (stage 5) the sun where it is now, not where the pictures and the ground were lit from
    vec2 sq = nn.rg / nn.a * 2.0 - 1.0; float bz = nn.b / nn.a; vec3 sn = vec3(sq, sqrt(max(0.0, 1.0 - dot(sq, sq))));
    if (bz < 0.5 / 255.0) {   // the ground: art.js groundPixels' hill shading, from its slope (the drawn one, back to the world's axes)
      vec2 nw = vec2(sn.x * uRot.x + sn.y * uRot.y, -sn.x * uRot.y + sn.y * uRot.x), gr = -nw / (max(sn.z, 0.2) * uHD);
      float lo = -0.45 - 0.12 * (uHS - 1.0), hi = 0.4 + 0.1 * (uHS - 1.0);
      float l0 = clamp(dot(gr, vec2(0.937, -0.351)) * 4.2 * uHS, lo, hi), l1 = clamp(dot(gr, uSunG) * 4.2 * uHS * uGroundSt, lo, hi);
      c *= (1.0 + l1 * (l1 > 0.0 ? uSunC : vec3(1.0))) / (1.0 + l0);
    } else if (bz > 1.5 / 255.0) {   // a voxel picture: voxel.js renderVox's light (0.5 + 0.68 x the sun on it), new over old
      c *= (uAmb + 0.68 * uSunSt * max(0.0, dot(sn, uSunL)) * uSunC) / (0.5 + 0.68 * max(0.0, dot(sn, uBakeL)));
    }
    c = min(c, 1.0);
  }
  vec2 nxy = nn.a > 0.5 ? nn.rg / nn.a * 2.0 - 1.0 : vec2(0.0);
  if (uNrmK > 0.0 && nn.a > 0.5 && nn.r + nn.g > 0.01 && dot(nxy, nxy) > 0.0004) {   // (flat ground and tops: lit as 2D, no lookups)
    vec3 n = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
    vec2 d = 2.0 / uHalf;
    vec2 g = vec2(lightAt(uv + vec2(d.x, 0.0)) - lightAt(uv - vec2(d.x, 0.0)), lightAt(uv - vec2(0.0, d.y)) - lightAt(uv + vec2(0.0, d.y)));   // (x right, y toward the camera: down the view)
    // Sides facing the light brighter, sides turned away darker, as much as the light has a clear direction here (the
    // slope's steepness) and less on tops (facing up): on average as bright as 2D, so the pictures keep their colours.
    bool ground = nn.b < 0.002 * nn.a;   // (blue: the pictures' height, 2/255 and up, or 1/255 a glowing part; the ground's 0)
    float m = length(g), w = m > 1e-4 ? smoothstep(0.0, 0.05, m) * (ground ? 1.0 : 1.0 - 0.6 * n.z) : 0.0;
    float f = m > 1e-4 ? dot(n.xy, g / m) : 0.0;
    if (ground) f = clamp(f * 3.0, -1.0, 1.0);   // (the hills are gentle: their slopes facing a light catch it as a wall would)
    nf = 1.0 + uNrmK * w * (f > 0.0 ? 0.75 * f : 0.3 * f);   // (turned away: only a little darker, so a blast's glow is not lost on what stands round it)
  }
  vec2 s = (P + uOrg - uCam) / uScr;   // where on the screen (0..1)
  if (uLook > 0.5) {   // look.js drawLook
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), uSat);
    c *= uGrade;
    vec2 D = vec2(0.8, 1.2) * uScr; float t = clamp(dot(s * uScr, D) / dot(D, D), 0.0, 1.0);
    vec4 sg = t < 0.45 ? vec4(uSun.rgb, uSun.a * (1.0 - t / 0.45)) : vec4(uShade.rgb, uShade.a * (t - 0.45) / 0.55);
    c = mix(c, vec3(sl(c.r, sg.r), sl(c.g, sg.g), sl(c.b, sg.b)), sg.a);
    if (uHaze.a > 0.005) { float a = uHaze.a * mix(1.0, 0.35, clamp(s.y, 0.0, 1.0)); c = mix(c, c + uHaze.rgb - c * uHaze.rgb, a); }
    if (uCloudK > 0.0) { vec2 X = P + uOrg; c = mix(c, c * texture(uCloud, vec2((X.x - uT * 9.0) / 7.0, (X.y - uT * 3.5) / 5.25) / 256.0).rgb, uCloudK); }
    float lit = clamp((1.0 - texture(uSh, uv).r) * nf, 0.0, 1.0);
    c = mix(c, uTint.rgb, uTint.a * (1.0 - lit));
    c = min(c + texture(uGlow, uv).rgb * uGlowK * nf, 1.0);
    vec3 pl = min(texture(uPool, uv).rgb * nf, 1.0); c = c + pl - c * pl;
    vec2 q = (s - 0.5) * uScr; float r0 = min(uScr.x, uScr.y) * 0.35, r1 = length(uScr) * 0.6;
    c = mix(c, uVig.rgb, uVig.a * clamp((length(q) - r0) / (r1 - r0), 0.0, 1.0));
  }
  if (uWarmK > 0.0) c = mix(c, c * vec3(1.0, 0.6667, 0.4314), uWarmK);   // art.js drawNight: dusk and dawn
  if (uNight > 0.0) {
    float lit = clamp((1.0 - texture(uSh, uv).g) * nf, 0.0, 1.0);
    c = mix(c, uNightC.rgb, uNightC.a * uNight * (1.0 - lit));
    c = min(c + texture(uWarm, uv).rgb * nf, 1.0);
  }
  o = uLayer > 0.5 ? vec4(clamp(c, 0.0, 1.0) * sc.a, sc.a) : vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
  function init3() {
    const mk = (t, src) => { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    P3 = gl.createProgram(); gl.attachShader(P3, mk(gl.VERTEX_SHADER, VS3)); gl.attachShader(P3, mk(gl.FRAGMENT_SHADER, FS3)); gl.linkProgram(P3);
    if (!gl.getProgramParameter(P3, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P3));
    loc3 = { aQ: gl.getAttribLocation(P3, 'aQ') };
    for (const n of ['uLayer', 'uScene', 'uNrm', 'uSh', 'uGlow', 'uWarm', 'uPool', 'uCloud', 'uSize', 'uRS', 'uOrg', 'uCam', 'uScr', 'uHalf', 'uLook', 'uSat', 'uGlowK', 'uCloudK', 'uWarmK', 'uNight', 'uT', 'uNrmK', 'uGrade', 'uSun', 'uShade', 'uHaze', 'uTint', 'uVig', 'uSunK', 'uSunSt', 'uGroundSt', 'uHD', 'uHS', 'uBakeL', 'uSunL', 'uRot', 'uSunG', 'uAmb', 'uSunC', 'uNightC']) loc3[n] = gl.getUniformLocation(P3, n);
    tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  }
  // Soft pictures (lights) into a light buffer: [picture, view x, view y, w, h, alpha]; the blend set by the caller.
  function splat(list, L, hw, hh, sc) {
    if (!list.length) return;
    const quads = [];
    for (const [img, x, y, w, h, a] of list) {
      const X = (x - L.vx) * sc, Y = (y - L.vy) * sc, W2 = w * sc, H2 = h * sc;
      if (X > hw || Y > hh || X + W2 < 0 || Y + H2 < 0 || a <= 0) continue;
      quads.push({ q: [X, Y, X + W2, Y, X, Y + H2, X + W2, Y + H2], u0: 0, v0: 0, u1: 1, v1: 1, d: 0, a: Math.min(1, a), b: -1, tex: spriteTex(img), s: 1 });
    }
    const by = new Map(); for (const r of quads) { const l = by.get(r.tex); if (l) l.push(r); else by.set(r.tex, [r]); }   // (every blend used here is order-free: grouped by picture)
    quads.length = 0; for (const l of by.values()) quads.push(...l);
    gl.uniform2f(loc2.uSize, hw, hh);
    R.lightQuads += quads.length;
    if (quads.length) R.calls += drawQuads(quads, false);
  }
  // (stage 5) The sun over the day on the maps with day and night (art.js dayNight's day: DAY_LEN, DAY_START): it comes
  // round from one side in the morning to the other in the evening (up to SUN_SWING radians either side of where the
  // pictures and the hills were lit from, at noon: no change then, and never so far that the cast shadows, which stay
  // where they were baked, look wrong), lower and so raking at dawn and dusk; at night only a moon from the baked side.
  // Maps without day and night keep the baked sun (no change). ?gl=nosun: off.
  const SUN_SWING = 1.2, MOON = 0.45;
  R.sun = !/[?&]gl=nosun\b/.test(q);
  function sunNow(t) {
    const p = dayPhase(t), h = Math.sin((p - 0.25) * Math.PI * 2);
    const day = Math.max(0, Math.min(1, (h + 0.05) / 0.35)), sm = day * day * (3 - 2 * day);
    const th = Math.max(-SUN_SWING, Math.min(SUN_SWING, (p - 0.5) * 4)) * sm, e = Math.max(0, Math.min(1, h)) * sm + (1 - sm);
    const ct = Math.cos(th), st2 = Math.sin(th), lx = LIGHT[0] * ct - LIGHT[1] * st2, ly = LIGHT[0] * st2 + LIGHT[1] * ct;
    const k = 1 + (1 - e) * 2, ll = Math.hypot(lx * k, ly * k, LIGHT[2]);   // (low sun: more of it from the side)
    const gx = 0.937 * ct - (-0.351) * st2, gy = 0.937 * st2 + (-0.351) * ct;
    const low = (1 - e) * sm;   // (a low sun: less light from the sky round it, and warmer)
    return { l: [lx * k / ll, ly * k / ll, LIGHT[2] / ll], g: [gx, gy], st: sm + (1 - sm) * MOON, gst: (sm * (1 + (1 - e) * 0.8)) + (1 - sm) * MOON, th, e,
      amb: 0.5 - 0.1 * low, col: [1 + 0.1 * low, 1 - 0.03 * low, 1 - 0.16 * low] };
  }
  R.sunNow = sunNow;
  function lightPass(L) {
    if (!P3) init3();
    const W = FW, H = FH, LS = R.lightScale = R.lite ? 0.25 : 0.5, hw = Math.max(1, Math.round(W * LS)), hh = Math.max(1, Math.round(H * LS)), B = lightBufs(hw, hh);
    const dnMap = !!(L && G && typeof MAPS !== 'undefined' && MAPS[validMap(G.mapId)].daynight), DN = dnMap ? dayNight(G.t) : { night: 0, warm: 0 };
    const look = !!(L && typeof LOOK !== 'undefined' && LOOK.light && (!dnMap || LOOK.mood) && typeof lookDayLights === 'function');
    const nightArg = dnMap ? DN.night : undefined, dn = nightArg === undefined ? 1 : 1 - nightArg, nightOn = !!L && dnMap && DN.night >= 0.01;
    const M = look ? lookMood(G.t) : null, dayL = look ? lookDayLights(L.vx, L.vy, W, H, nightArg) : [], nL = nightOn ? nightLights(L.vx, L.vy, W, H, DN.night) : [];
    R.lights = dayL.length + nL.length; R.lightQuads = 0;
    useP2(); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.viewport(0, 0, hw, hh);
    const Lp = look ? lookPics : null, sc = 0.5 * hw / Math.max(1, W / 2);
    const to = (i, r, g2, b2, a2) => { gl.bindFramebuffer(gl.FRAMEBUFFER, B.b[i].f); gl.clearColor(r, g2, b2, a2); gl.clear(gl.COLOR_BUFFER_BIT); };
    // 0: holes (red: drawLook's shade; green: the night), each light keeping (1 - its share): dst x (1 - src alpha)
    to(0, 1, 1, 1, 1); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.colorMask(true, false, false, false);
    splat(dayL.map(([x, y, r, a, , f]) => [Lp.hole, x - r, y - r * f, r * 2, r * 2 * f, a]), L, hw, hh, sc);
    gl.colorMask(false, true, false, false);
    if (nightOn) { const lp = nightLightPic(); splat(nL.map(([x, y, r, a]) => [lp, x - r, y - r, r * 2, r * 2, Math.min(1, a * (0.92 + Math.random() * 0.08))]), L, hw, hh, sc); }
    gl.colorMask(true, true, true, true);
    // 1: the glow, each spot as bright as its brightest light
    to(1, 0, 0, 0, 0); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    splat(dayL.map(([x, y, r, a, col, f]) => { const rr = col[0] === 'p' ? r : r * 0.75; return [Lp[col], x - rr, y - rr * f, rr * 2, rr * 2 * f, a]; }), L, hw, hh, sc);
    gl.blendEquation(gl.FUNC_ADD);
    // 2: the night's warm light, added
    to(2, 0, 0, 0, 0); gl.blendFunc(gl.ONE, gl.ONE);
    if (nightOn) { const gp = (typeof lampGlowPic !== 'undefined' && lampGlowPic) || nightLightPic(); splat(nL.filter((l) => l[4]).map(([x, y, r, a]) => [gp, x - r * 0.6, y - r * 0.6, r * 1.2, r * 1.2, Math.min(1, 0.12 * nightStyle().glow * a * DN.night)]), L, hw, hh, sc); }
    // 3: the pools' colour by day, screened
    to(3, 0, 0, 0, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    splat(dayL.filter((l) => l[4][0] === 'p').map(([x, y, r, a, col, f]) => [Lp[col], x - r, y - r * f, r * 2, r * 2 * f, a * POOL_DAY]), L, hw, hh, sc);
    // The scene, lit, into the canvas.
    litFb(W * RS, H * RS); gl.viewport(0, 0, W * RS, H * RS); gl.disable(gl.BLEND);
    gl.useProgram(P3);
    const bind = (u, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc3[u], i); };
    if (look && !cloudT && typeof cloudShadowPic === 'function') cloudT = texFrom(cloudShadowPic(), true);
    bind('uScene', SC.c, 0); bind('uNrm', SC.n, 1); bind('uSh', B.b[0].t, 2); bind('uGlow', B.b[1].t, 3); bind('uWarm', B.b[2].t, 4); bind('uPool', B.b[3].t, 5); bind('uCloud', cloudT || R.none, 6);
    gl.uniform2f(loc3.uSize, W * RS, H * RS); gl.uniform1f(loc3.uRS, RS); gl.uniform2f(loc3.uHalf, hw, hh);
    gl.uniform2f(loc3.uOrg, L ? L.vx : 0, L ? L.vy : 0); gl.uniform2f(loc3.uCam, L ? L.cam[0] : 0, L ? L.cam[1] : 0); gl.uniform2f(loc3.uScr, L ? L.sw : W, L ? L.sh : H);
    gl.uniform1f(loc3.uLayer, 0); gl.uniform1f(loc3.uLook, look ? 1 : 0); gl.uniform1f(loc3.uT, G ? G.t : 0); gl.uniform1f(loc3.uNrmK, L && !R.lite ? R.nrmK : 0);
    const SUN = L && dnMap && R.sun ? sunNow(G.t) : null;
    gl.uniform1f(loc3.uSunK, SUN ? 1 : 0);
    if (SUN) {
      gl.uniform1f(loc3.uSunSt, SUN.st); gl.uniform1f(loc3.uGroundSt, SUN.gst); gl.uniform3f(loc3.uBakeL, ...LIGHT); gl.uniform3f(loc3.uSunL, ...SUN.l);
      gl.uniform2f(loc3.uSunG, ...SUN.g); gl.uniform2f(loc3.uRot, VIEW.c, VIEW.s); gl.uniform1f(loc3.uAmb, SUN.amb); gl.uniform3f(loc3.uSunC, ...SUN.col);
      if (typeof hillDrawSync === 'function') hillDrawSync(); gl.uniform1f(loc3.uHD, typeof HILL_DRAW !== 'undefined' ? HILL_DRAW : 1); gl.uniform1f(loc3.uHS, typeof hillShadeFor === 'function' && G ? hillShadeFor(G.mapId) : typeof HILL_SHADE !== 'undefined' ? HILL_SHADE : 1);
    }
    gl.uniform1f(loc3.uWarmK, L && DN.warm > 0.01 ? 0.32 * DN.warm : 0); gl.uniform1f(loc3.uNight, nightOn ? DN.night : 0);
    { const NS = nightStyle(); gl.uniform4f(loc3.uNightC, NS.c[0] / 255, NS.c[1] / 255, NS.c[2] / 255, NS.a); }
    if (look) {
      const c4 = (c, m) => [c[0] / 255, c[1] / 255, c[2] / 255, c[3] * m];
      gl.uniform1f(loc3.uSat, M.sat * (M.sat < 0 ? 1 : dn)); gl.uniform3f(loc3.uGrade, ...M.grade.map((c) => Math.round(255 - (255 - c) * dn) / 255));
      gl.uniform4f(loc3.uSun, ...c4(M.sun, dn)); gl.uniform4f(loc3.uShade, ...c4(M.shade, dn)); gl.uniform4f(loc3.uHaze, ...c4(M.haze, dn));
      gl.uniform4f(loc3.uTint, ...c4(M.tint, dn)); gl.uniform4f(loc3.uVig, ...c4(M.vig, dn));
      gl.uniform1f(loc3.uGlowK, 0.3 * (0.5 + 0.5 * dn)); const ck = dn * (M.cloud === undefined ? 1 : M.cloud); gl.uniform1f(loc3.uCloudK, ck > 0.02 ? ck : 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.enableVertexAttribArray(loc3.aQ); gl.vertexAttribPointer(loc3.aQ, 2, gl.FLOAT, false, 8, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); R.calls++;
    gl.activeTexture(gl.TEXTURE0);
  }
  // The lit frame (the view's size), then put on the screen by present.
  let LIT = null, P4 = null, loc4 = null;
  function litFb(w, h) {
    if (!LIT || LIT.w !== w || LIT.h !== h) {
      if (LIT) { gl.deleteTexture(LIT.t); gl.deleteFramebuffer(LIT.f); }
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      LIT = { w, h, t, f };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, LIT.f);
  }
  const VS4 = `#version 300 es
in vec2 aQ; uniform vec4 uRect; uniform vec2 uScreen; out vec2 vUV;
void main() { vec2 p = uRect.xy + aQ * uRect.zw; vUV = vec2(aQ.x, 1.0 - aQ.y); gl_Position = vec4(p.x / uScreen.x * 2.0 - 1.0, 1.0 - p.y / uScreen.y * 2.0, 0.0, 1.0); }`;
  const FS4 = `#version 300 es
precision mediump float; in vec2 vUV; out vec4 o; uniform sampler2D uLit;
void main() { o = texture(uLit, vUV); }`;
  // The lit frame onto the screen (ui.js, where the 2D way puts the view on the screen): its rectangle on the canvas (x,
  // y, w, h in canvas px, the camera's offset and shake included), smoothed when zoomed out, as the 2D way. The page's
  // canvas (#game) is cleared over it and keeps the HUD bits.
  R.present = (game, x, y, w, h, smooth) => {
    if (failed || !LIT) return false;
    try {
      if (!P4) {
        const mk = (t, src) => { const sh = gl.createShader(t); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
        P4 = gl.createProgram(); gl.attachShader(P4, mk(gl.VERTEX_SHADER, VS4)); gl.attachShader(P4, mk(gl.FRAGMENT_SHADER, FS4)); gl.linkProgram(P4);
        if (!gl.getProgramParameter(P4, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P4));
        loc4 = { aQ: gl.getAttribLocation(P4, 'aQ'), uRect: gl.getUniformLocation(P4, 'uRect'), uScreen: gl.getUniformLocation(P4, 'uScreen'), uLit: gl.getUniformLocation(P4, 'uLit') };
        R.unit = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, R.unit); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]), gl.STATIC_DRAW);
      }
      if (cv.width !== game.width || cv.height !== game.height) { cv.width = game.width; cv.height = game.height; }
      if (cv.style.width !== game.style.width || cv.style.height !== game.style.height) { cv.style.width = game.style.width; cv.style.height = game.style.height; }
      if (cv.style.display) cv.style.display = '';
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(P4);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, LIT.t); gl.uniform1i(loc4.uLit, 0);
      if (!R.linS) { R.linS = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(R.linS, k, gl.LINEAR); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
      gl.bindSampler(0, smooth || (RS > 1 && !motionSampling) ? R.linS : null);   // (keep standard art sharp; HD uses linear sampling)
      gl.uniform4f(loc4.uRect, x, y, w, h); gl.uniform2f(loc4.uScreen, cv.width, cv.height);
      gl.bindBuffer(gl.ARRAY_BUFFER, R.unit); gl.enableVertexAttribArray(loc4.aQ); gl.vertexAttribPointer(loc4.aQ, 2, gl.FLOAT, false, 8, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6); R.calls++;
      if (R.u2Frame && LIT2) {   // units2x: the units' layer over the frame, at its own finer scale
        gl.bindSampler(0, null); gl.bindTexture(gl.TEXTURE_2D, LIT2.t);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES, 0, 6); R.calls++;
        gl.disable(gl.BLEND);
      }
      gl.bindSampler(0, null); sync('wPres');
      if (capReady && capWant) { const w = capWant, imgs = capReady; capWant = null; capReady = null; try { w.resolve(capture(imgs)); } catch (err) { w.reject(err); } }
      try { gpuEnd(); } catch (_) {}
      if (!live) note('drawing ' + cv.width + 'x' + cv.height);
      R.markLive();
      return true;
    } catch (err) { failed = true; lose('present: ' + (err && err.message)); console.warn('WebGL present off:', err); note('present off: ' + (err && err.message)); return false; }
  };
  // The probe (ui.js sets R.probe while the Deploying card is up and for a few seconds after): wait for the GPU after
  // each stage (a 1-pixel read makes the page wait until everything handed over so far is done) and add the ms waited to
  // R.ev (wPre: work from before this frame's drawing, wFlush: the per-frame atlas and picture uploads, wScene: the
  // ground and everything on it, wLight: the light pass, wOver: weather and HUD over the light, wPres: onto the screen).
  // A freeze that shows in none of them happened after the frame was handed over (putting it on the screen).
  const px1 = new Uint8Array(4);
  // The GPU's own time for a frame (match reports, report.js): a timer query from R.ground to the end of R.present, where
  // the browser offers one (EXT_disjoint_timer_query_webgl2; most computers, rarely phones). Read a few frames later,
  // when it is ready: R.gpuMs, the latest frame's ms (null where there is no timer). Results from a frame the GPU was
  // interrupted in (disjoint) are dropped.
  let tq = null, tqOn = null; const tqWait = [];
  R.gpuMs = null;
  function gpuBegin() {
    if (tq === null) tq = gl.getExtension('EXT_disjoint_timer_query_webgl2') || false;
    if (!tq) return;
    if (tqOn) gpuEnd();
    for (let i = 0; i < tqWait.length; i++) {
      const q = tqWait[i];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue;
      const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT);
      if (!disjoint) R.gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q); tqWait.splice(i--, 1);
    }
    if (tqWait.length > 6) return;   // (none read back for a while: skip this frame)
    tqOn = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, tqOn);
  }
  function gpuEnd() { if (!tqOn) return; gl.endQuery(tq.TIME_ELAPSED_EXT); tqWait.push(tqOn); tqOn = null; }
  function sync(k) {
    if (!R.probe || !R.ev) return;
    const a = performance.now();
    try { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); } catch (_) {}
    R.ev[k || 'wPre'] = (R.ev[k || 'wPre'] || 0) + performance.now() - a;
  }
  R.hide = () => { if (cv && !cv.style.display) cv.style.display = 'none'; };   // (a frame drawn the 2D way: the page's canvas covers it all)
  // Lighter light when frames run slow (owner, 2026-11-24, after slow minutes on a desktop: 27 ms frames in the hand-over
  // with little on screen, so the GPU falling behind): R.lite draws the light buffers at a quarter of the frame (instead of
  // a half) and leaves out the sides lit by the normal maps (16 texture reads a pixel). On when frames average over
  // LITE_ON ms for LITE_IN s, off again after LITE_OUT s under LITE_OFF ms; going back in soon after leaving doubles the
  // next wait out (up to 4 minutes), so it does not switch back and forth. ?gl=full: never; ?gl=lite: always.
  const LITE_ON = 24, LITE_OFF = 18, LITE_IN = 2, LITE_OUT = 8;
  const liteQ = /[?&]gl=(full|lite)\b/.exec(q);
  R.lite = !!liteQ && liteQ[1] === 'lite'; R.liteN = 0; R.held = false;
  let liteAt = 0, liteEma = 16, liteSince = 0, liteOut = LITE_OUT, liteLeft = -1e9;
  function liteTick(now) {
    const gap = liteAt ? now - liteAt : 16; liteAt = now;
    if (liteQ || R.held || gap > 250) return;   // (a pause or the app put away: not a slow frame; R.held: the frame benchmark holds the light as it is, ui.js holdRes)
    liteEma += (gap - liteEma) * 0.1;
    const want = R.lite ? liteEma < LITE_OFF : liteEma > LITE_ON;
    if (!want) { liteSince = now; return; }
    if (now - liteSince < (R.lite ? liteOut : LITE_IN) * 1000) return;
    R.lite = !R.lite; liteSince = now;
    if (R.lite) { R.liteN++; liteOut = now - liteLeft < 60000 ? Math.min(240, liteOut * 2) : LITE_OUT; } else liteLeft = now;
  }
  // The HD frame steps down when the GPU cannot keep up (owner, 2026-12-02: older work PCs with no graphics card of their
  // own fell to 10-17 fps late in co-op battles with HD on, the GPU at 25-40 ms a frame, against 6-10 ms on the same kind of
  // PC with HD off). With the light already lighter (R.lite), frames still averaging over FR_SLOW ms and, where the browser
  // times the GPU, the GPU over FR_GPU ms, for FR_IN s: RS goes to 1 (a quarter of the pixels) for the rest of the battle.
  // The HD pictures stay (drawn at 1x, still smooth); the next battle starts at HD's frame again. Phones have no GPU timer
  // and run at 30 fps: FR_SLOW_NT (under about 22 fps) for them. Not in a battle's first FR_START s. ?gl=full: never.
  const FR_SLOW = 30, FR_SLOW_NT = 45, FR_GPU = 18, FR_IN = 10, FR_START = 20;
  let rsG = null, fSlow = 0, gpuEma = 0;
  function frameTick(now) {
    if (RS === 1 || liteQ || R.held) return;
    if (R.gpuMs != null) gpuEma += (R.gpuMs - gpuEma) * 0.05;
    if (!G || G.t < FR_START || G.paused) { fSlow = now; return; }   // (loading and the first seconds run slow anyway)
    const slow = R.lite && (R.gpuMs != null ? liteEma > FR_SLOW && gpuEma > FR_GPU : liteEma > FR_SLOW_NT);
    if (!slow) { fSlow = now; return; }
    if (!fSlow) fSlow = now;
    if (now - fSlow < FR_IN * 1000) return;
    RS = R.rs = 1; R.rsDown = { t: G ? Math.round(G.t) : 0, gpu: +gpuEma.toFixed(1), ms: +liteEma.toFixed(1) };
    try { if (typeof UIBridge === 'object' && UIBridge.tip) UIBridge.tip('Graphics lowered to keep the battle smooth'); } catch (_) {}
  }
  R.listEnd = (v, L) => {
    if (!rec) return;
    try {
      R.calls = 0; R.quads = 0; R.bitRows = 0; R.ufxOk = false;
      sync(null);
      const t0 = performance.now();
      flush(); sync('wFlush');
      impMake();
      const u2 = U2 ? rec.findIndex((r) => r.u2) : -1;
      sceneFb(FW * RS, FH * RS); drawRec(true, u2 >= 0 ? rec.filter((r) => !r.u2) : null); sync('wScene');
      const t1 = performance.now();
      lightPass(L || null); sync('wLight');
      if (typeof drawParts === 'object') drawParts.gLit += performance.now() - t1;
      R.u2Frame = false;
      if (u2 >= 0) { unitLayer(u2); sync('wU2'); }
      const t2 = performance.now();
      R.overQuads = 0;
      if (L && L.over) {   // what goes over the light, recorded the same way, drawn into the lit frame without depth
        const g = R.listBegin(v, true);
        // (units2x: into the units' layer, over them, so the shroud and lamps still cover units; present lays it on the frame)
        if (g) { L.over(g); flush(); const n = R.quads; if (R.u2Frame) { gl.bindFramebuffer(gl.FRAMEBUFFER, LIT2.f); drawK = U2; } try { drawRec(false); } finally { drawK = 0; } R.overQuads = R.quads - n; }
        sync('wOver');
      }
      R.lit = true;   // (ui.js clears the view for the HUD bits and calls present)
      if (capWant && capImgs) { capReady = capImgs; capImgs = null; }   // (captured once present has put the frame on the canvas)
      else if (capWant && !capReady) capImgs = new Set();   // (the next frame's pictures are gathered, then it is captured)
      R.ms = { rec: t1 - t0, light: t2 - t1, over: performance.now() - t2 };   // (CPU time of each part; the GPU's runs after)
    } catch (err) { failed = true; lose('list: ' + (err && err.message)); console.warn('WebGL list off:', err); note('list off: ' + (err && err.message)); }
    rec = null;
  };
  // units2x (U2 above): the units' layer. From the first unit's quad on, in the scene's order: a unit's quads drawn as
  // usual, anything else drawn normally over it ('source-over') cut out of the layer (the eraser blend, 4), the rest
  // (added, multiplied) left out. Depth: the 1x ground's, scaled up, so a hill in front hides a unit along the very edge
  // the 1x ground shows. Then lit by the light pass's own buffers (FS3 with uLayer: alpha kept, premultiplied).
  let SC2 = null, LIT2 = null;
  function unitLayer(i0) {
    const list = [];
    for (let i = i0; i < rec.length; i++) { const r = rec[i]; if (r.u2) list.push(r); else if (r.b === 0) list.push({ ...r, b: 4 }); }
    const w = FW * U2, h = FH * U2;
    if (!SC2 || SC2.w !== w || SC2.h !== h) {
      if (SC2) { gl.deleteTexture(SC2.c); gl.deleteTexture(SC2.n); gl.deleteRenderbuffer(SC2.d); gl.deleteFramebuffer(SC2.f); gl.deleteTexture(LIT2.t); gl.deleteFramebuffer(LIT2.f); }
      const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
      SC2 = { w, h, c: mk(), n: mk(), d: gl.createRenderbuffer(), f: gl.createFramebuffer() };
      gl.bindRenderbuffer(gl.RENDERBUFFER, SC2.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, SC2.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, SC2.c, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, SC2.n, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, SC2.d);
      LIT2 = { t: mk(), f: gl.createFramebuffer() };
      gl.bindFramebuffer(gl.FRAMEBUFFER, LIT2.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, LIT2.t, 0);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, SC.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, SC2.f);
    gl.blitFramebuffer(0, 0, SC.w, SC.h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, SC2.f); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    useP2(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND);
    gl.uniform2f(loc2.uSize, FW, FH); gl.uniform1i(loc2.uTex, 0); gl.activeTexture(gl.TEXTURE0);
    unitUniforms();
    R.calls += drawQuads(list, true); R.quads += list.length; R.u2Quads = list.length;
    gl.bindSampler(0, null); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // Lit: P3 keeps the light pass's uniforms and its light buffers (units 2 to 6); only the scene and its size change.
    gl.bindFramebuffer(gl.FRAMEBUFFER, LIT2.f); gl.viewport(0, 0, w, h);
    gl.useProgram(P3);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, SC2.c); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, SC2.n); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(loc3.uSize, w, h); gl.uniform1f(loc3.uRS, U2); gl.uniform1f(loc3.uLayer, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.enableVertexAttribArray(loc3.aQ); gl.vertexAttribPointer(loc3.aQ, 2, gl.FLOAT, false, 8, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); R.calls++;
    R.u2Frame = true;
  }
  R.off = () => { failed = true; };
  // diag.js (diagnostics only): what WebGL keeps for the battle: textures by kind, the bits atlases, ground tiles on the GPU.
  R.diag = () => {
    let texN = 0, texPx = 0, big = 0;
    for (const t of texOf.values()) { texN++; const w = (t.w || 0) * (t.h || 0); texPx += w; if (w > big) big = w; }
    return { texOf: texN, texOfMB: Math.round(texPx * 4 / 1048576), texOfBiggestMP: Math.round(big / 1e5) / 10, atlases: atlases.length, atlPages: atl ? atl.length : 0, atlEmptied: R.atlEmptied || 0, groundTex: S && S.tex ? S.tex.size : 0, failed: !!failed };
  };
  R.ready = () => !failed && !R.paused && !!G && !!G.ground && !!G.ground.gl;   // (this frame will be drawn by WebGL, as far as can be told before)
  return R;
})();
