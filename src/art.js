'use strict';
// The strike warning's thin light inner line (round 4 A/B, art.js 'warn'): off by default until the owner picks; ?warnline=1 turns it on.
const WARN_LINE = { on: typeof location !== 'undefined' && /[?&]warnline=1\b/.test(location.search || '') };
// Terrain painting, sprite drawing, effects and sidebar cameos. Units, structures and scenery
// come from the voxel models in models.js; this file puts them on screen.

// The last frame's drawing time by part (ms) and how many trees, units and effects it drew: set by ui.js draw, read by
// the match report (report.js noteFrame) for each minute's average and its slowest drawing frame.
const drawParts = { gnd: 0, tsh: 0, crag: 0, list: 0, sort: 0, tree: 0, bld: 0, unit: 0, misc: 0, edge: 0, fx: 0, air: 0, gpu: 0, bars: 0, blit: 0, night: 0, wthr: 0, gRes: 0, gFill: 0, gCall: 0, gLit: 0, nTree: 0, nUnit: 0, nFx: 0, nBld: 0 };
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// Rendered pictures (voxel.js renderVox) are kept in ordinary memory, not on the graphics chip (willReadFrequently, chosen at
// a canvas's first getContext): a graphics driver reset wipes the canvases Chrome keeps on the GPU (owner, 2026-12-02: York's
// PC without a graphics card of its own flashed white mid-battle and every structure went invisible, the units not; with HD
// off the structures are rendered here, lookstructs.js, while units come from the baked sheets' ImageBitmaps). Wrapped here
// rather than changed in voxel.js or mkCanvas, whose text the baked sheets' and crags' hashes cover; the pixels are the same.
if (typeof renderVox === 'function') {
  const renderVox0 = renderVox, mk0 = mkCanvas;
  const mkCpu = (w, h) => { const c = mk0(w, h); c.getContext('2d', { willReadFrequently: true }); return c; };
  let depth = 0;
  renderVox = function (...a) {
    if (!depth++) mkCanvas = mkCpu;   // (voxel.js downsample makes its canvases with mkCanvas)
    try { return renderVox0.apply(this, a); } finally { if (!--depth) mkCanvas = mk0; }
  };
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// HD graphics (owner, 2026-11-25: "go ahead ... as an HD option"; looks only, both modes). Off: the game as before. On (menu
// Options, localStorage rh-hd; ?hd=1 / ?hd=0 for one load), with WebGL only: the frame is drawn at HD.K times the world's
// pixels (gl.js R.rs) and the sprites come from sprites-hd/ (tools/bake-sprites.js --hd: the models built at 4x detail, the
// pictures at 2x, soft shadows); what is not baked is rendered live at 2x (hdSprite below). A picture with _k > 1 holds
// _k pixels per world pixel and is always drawn at its world size (hdArgs): code that places pictures keeps world units.
const HD = (() => {
  const q = typeof location !== 'undefined' ? location.search : '';
  let pref = false;
  try { pref = typeof localStorage !== 'undefined' && localStorage.getItem('rh-hd') === '1'; } catch (_) {}
  if (/[?&]hd=1\b/.test(q)) pref = true;
  if (/[?&]hd=0\b/.test(q)) pref = false;
  if (typeof location !== 'undefined' && /[?&#]motiontest\b/.test(location.search + location.hash)) pref = false;   // (the motion test: the same 1x art on every link)
  const gl2 = typeof WebGL2RenderingContext !== 'undefined' && !/[?&]gl=off\b/.test(q) && !(typeof HEADLESS !== 'undefined' && HEADLESS);
  // HD ground (owner, 2026-11-25: full 2x ground, computers first, phones behind a switch to try): the ground's tiles
  // painted at HD.K pixels per world pixel. On by default on a computer, off on a phone or tablet (memory: four times
  // the ground); Options "HD ground" (rh-hd-ground '1' / '0'), ?hdground=1 / 0 for one load. Only with HD on.
  const phone = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 0 || /iPhone|iPad|iPod|Android/.test(navigator.userAgent));
  let gp = null;
  try { gp = typeof localStorage !== 'undefined' ? localStorage.getItem('rh-hd-ground') : null; } catch (_) {}
  let ground = gp === '1' ? true : gp === '0' ? false : !phone;
  if (/[?&]hdground=1\b/.test(q)) ground = true;
  if (/[?&]hdground=0\b/.test(q)) ground = false;
  return { K: 2, pref, on: pref && gl2, phone, groundPref: ground, ground: pref && gl2 && ground };
})();
// Remaster prototype (2026-12-03, not released, looks only, both modes; docs/NOTES.md "Remaster prototype"): an opt-in A/B
// switch for a clearer look at playing zoom, after a study of Red Alert Remastered's screenshots (our own art only). Only in
// the address, for one load: ?remaster=1 (every part) or ?remaster=terrain,units,sidebar (some). Off: the game as before,
// byte for byte (the baked and compressed ground, the ordinary sprites, the sidebar).
//  - terrain: the ground painted with less fine grain (art.js groundPixels RM_GROUND), roads and worn ground clearer; painted
//    live (groundKey differs, so no baked ground and no compressed whole-map ground with it)
//  - units:   the Allied Medium Tank, Rifleman, Construction Yard and Ore Refinery from a small sheet of their own
//    (sprites-rm/, tools/bake-sprites.js --rm: the HD models' pictures at 2x), the rest as before
//  - sidebar: sharper build icons, clearer progress and READY (style.css body.rm-side, ui.js)
const RM = (() => {
  const m = typeof location !== 'undefined' && /[?&]remaster=([a-z0-9,]+)/.exec(location.search);
  const v = m ? m[1].split(',') : [], all = v.includes('1') || v.includes('all');
  const R = { terrain: all || v.includes('terrain'), units: all || v.includes('units'), sidebar: all || v.includes('sidebar') };
  R.any = R.terrain || R.units || R.sidebar;
  R.st = { sprites: 0, bytes: 0, loadMs: 0, cutMs: 0, tex: 0, texSd: 0 };
  R.stats = () => ({ terrain: R.terrain, units: R.units, sidebar: R.sidebar, ...R.st });
  return R;
})();
const RM_GROUND = RM.terrain;
// The ground's pixels per world pixel (HD ground: HD.K), and how much of the half-size grass blades HD ground mixes in.
const GK = HD.ground ? HD.K : 1, HD_FINE = 0.3;
// The frame's pixels per view pixel: 1, or HD.K while WebGL draws an HD frame (gl.js sets it; the 2D way keeps 1).
let FRAME_RS = 1;
const frameRound = (v) => (FRAME_RS > 1 ? Math.round(v * FRAME_RS) / FRAME_RS : Math.round(v));
// FRAME_ART: the scale the art's own detail is drawn for (HD's half-pixel limbs, plates and wheels). The same as FRAME_RS,
// except in the motion test (gl.js ?motionrs=N), where the frame is finer only so sprites can sit between view pixels and
// the art stays as at 1x.
let FRAME_ART = 1;
const artRound = (v) => (FRAME_ART > 1 ? Math.round(v * FRAME_ART) / FRAME_ART : Math.round(v));
// drawImage's arguments for a picture of _k pixels per world pixel, so it covers its world size: (x, y) gets the size,
// a source rectangle (given in world pixels, as for any sprite) is scaled to the picture's own.
function hdArgs(img, a) {
  const k = img._k, n = a.length;
  if (n === 2) return [a[0], a[1], img.width / k, img.height / k];
  if (n === 8) return [a[0] * k, a[1] * k, a[2] * k, a[3] * k, a[4], a[5], a[6], a[7]];
  return a;
}
// The world-size height and width of a sprite's picture.
const picW = (img) => img.width / (img._k || 1), picH = (img) => img.height / (img._k || 1);
// A picture at one pixel per world pixel (for what is painted into the ground, which is at that size): HD ones made smaller once.
const sdMemo = new WeakMap();
function sdPic(img) {
  if (!img || !(img._k > 1)) return img;
  let c = sdMemo.get(img);
  if (!c) {
    c = mkCanvas(Math.max(1, Math.round(picW(img))), Math.max(1, Math.round(picH(img))));
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    if (img._ox !== undefined) { c._ox = img._ox; c._oy = img._oy; }
    sdMemo.set(img, c);
  }
  return c;
}
// A cast shadow's mask softened (HD): blurred by about a world pixel, its edge fading instead of stepping.
function softShadow(c, k) {
  const P = Math.ceil(k * 1.5), o = mkCanvas(c.width + 2 * P, c.height + 2 * P), g = o.getContext('2d');
  g.filter = `blur(${(k * 0.75).toFixed(2)}px)`; g.drawImage(c, P, P); g.filter = 'none';
  o._pad = P;
  return o;
}

// The iso view (voxel.js VIEW): the battle is drawn on a context whose transform takes world coordinates to the
// turned, squashed view plane, which is right for the ground and everything lying on it. A sprite must stand upright,
// so uprightCtx(g) makes g draw any rendered sprite (a picture with _ox / _oy, set by renderVox and SpriteSheets)
// untransformed, with its origin at the screen spot its world origin projects to. While g.upright is set (units,
// effects, bars: everything that stands up), every other picture (stood at its middle), rectangle (pixels, bars,
// tracers) and label is placed the same way. Lines, arcs and outlines stay on the ground.
function uprightCtx(g) {
  if (g._upright) return g;
  g._upright = true; g.upright = false;
  const P = CanvasRenderingContext2D.prototype, di = P.drawImage, fr = P.fillRect, ft = P.fillText;
  // Only the transform changes for the one draw, so it alone is put back: a full save() / restore() for every
  // sprite, effect pixel and label was a quarter to two fifths of a big fight's frame on a large screen.
  // g._px (a picture painted into HD ground, standOnGround): the canvas holds _px pixels per world pixel, so an upright
  // draw is made at that scale (spots worked out in its pixels, then divided back), not at one pixel per pixel.
  g.drawImage = function (img, ...a) {
    const PX = g._px || 1;
    if (img && img._k > 1) {   // (HD: drawn at its world size)
      if (a.length === 8 && img._ox !== undefined) {   // (a part of a sprite: anchored by the source rectangle in world pixels)
        const b = hdArgs(img, a), m = g.getTransform(), ax = a[4] - img._ox - a[0], ay = a[5] - img._oy - a[1];
        b[4] = frameRound(m.a * ax + m.c * ay + m.e + a[4] * PX - ax * PX) / PX; b[5] = frameRound(m.b * ax + m.d * ay + m.f + a[5] * PX - ay * PX) / PX;
        g.setTransform(PX, 0, 0, PX, 0, 0); di.call(g, img, ...b); g.setTransform(m);
        return;
      }
      a = hdArgs(img, a);
    }
    const sprite = img && img._ox !== undefined;
    if (!sprite && !g.upright) return di.call(g, img, ...a);
    const n = a.length, j = n === 8 ? 4 : 0, dx = a[j], dy = a[j + 1];
    const w = n === 2 ? img.width : a[j + 2], h = n === 2 ? img.height : a[j + 3];
    // The anchor: a sprite's origin (allowing for a part cut from the source, as a structure rising from its pad),
    // anything else's middle.
    const ax = sprite ? dx - img._ox - (n === 8 ? a[0] : 0) : dx + w / 2, ay = sprite ? dy - img._oy - (n === 8 ? a[1] : 0) : dy + h / 2;
    const m = g.getTransform(), b = a.slice();
    b[j] = Math.round(m.a * ax + m.c * ay + m.e + (dx - ax) * PX) / PX; b[j + 1] = Math.round(m.b * ax + m.d * ay + m.f + (dy - ay) * PX) / PX;
    g.setTransform(PX, 0, 0, PX, 0, 0); di.call(g, img, ...b); g.setTransform(m);
  };
  g.fillRect = function (x, y, w, h) {
    if (!g.upright) return fr.call(g, x, y, w, h);
    const PX = g._px || 1, m = g.getTransform(), cx = x + w / 2, cy = y + h / 2;
    g.setTransform(PX, 0, 0, PX, 0, 0); fr.call(g, Math.round(m.a * cx + m.c * cy + m.e - w / 2 * PX) / PX, Math.round(m.b * cx + m.d * cy + m.f - h / 2 * PX) / PX, w, h); g.setTransform(m);
  };
  g.fillText = function (t, x, y, ...m) {
    if (!g.upright) return ft.call(g, t, x, y, ...m);
    const M = g.getTransform();
    g.setTransform(1, 0, 0, 1, 0, 0); ft.call(g, t, M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f, ...m); g.setTransform(M);
  };
  return g;
}

// Draws a pre-rendered sprite (and its cast shadow) with its origin at world (x, y).
// In the battle view (uprightCtx, g.upright) the picture is placed by rounding its spot once, on the screen. It used to be
// rounded on the map first (here) and again on the screen (uprightCtx), and a tank's hull and turret, each rounded twice on
// their own, slipped a pixel against each other as it drove (the turret seemed loose, the tank to jolt; at zoom 2 two screen
// pixels). on: the spot another picture was drawn at (what blit returns), so this one keeps a whole-pixel offset from it.
// Unit outlines (2026-11-30, looks only, both modes; owner: units blended into the ground): a thin edge round every
// unit's picture, so it stands out from grass, dirt and shadow. outlineOf(s, col) makes it once per sprite and colour
// (the picture's silhouette grown by one world pixel to the sides, up and down, filled with col); blit draws it between
// the shadow and the picture while blitOutline holds a colour (drawUnitBody sets it: OUTLINE.mode 'dark' or 'team',
// the team's light colour). Off unless ?outline=dark or ?outline=team is in the address (owner, 2026-11-30: the dark one
// did too little for soldiers and the team one changed the look too much; kept as variant B of the comparison below,
// and for the 2D way's Competitive, which has no shader to draw an edge with).
const OUTLINE = (() => {
  const m = typeof location !== 'undefined' && /[?&]outline=(\w+)/.exec(location.search);
  return { on: !!(m && /^(dark|team)$/.test(m[1])), mode: m && /^(dark|team)$/.test(m[1]) ? m[1] : 'team', dark: 'rgba(8,10,6,0.6)', teamA: 0.75 };
})();
const outlineMemo = new WeakMap();
let blitOutline = null;
function outlineOf(s, col) {
  const img = s && s.img;
  if (!img || !img.width || typeof document === 'undefined') return null;
  let per = outlineMemo.get(img);
  if (!per) outlineMemo.set(img, per = new Map());
  let o = per.get(col);
  if (o !== undefined) return o;
  const k = img._k || 1, d = Math.max(1, Math.round(k)), w = img.width, h = img.height;
  const c = mkCanvas(w + 2 * d, h + 2 * d), x = c.getContext('2d');
  for (const [ax, ay] of [[0, d], [2 * d, d], [d, 0], [d, 2 * d]]) x.drawImage(img, ax, ay);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  if (k > 1) c._k = k;
  o = { img: c, ox: s.ox - d / k, oy: s.oy - d / k };
  if (img._ox !== undefined) { c._ox = img._ox - d / k; c._oy = img._oy - d / k; }
  per.set(col, o); OUTLINE.made = (OUTLINE.made || 0) + 1;
  return o;
}
function unitOutlineCol(u, force) {
  if (!OUTLINE.on && !force) return null;
  if ((force || OUTLINE.mode) === 'team') {
    const t = G.teams[u.team], c = t && t.pal && t.pal.light;
    if (c) { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${OUTLINE.teamA})`; }
  }
  return OUTLINE.dark;
}
// Unit visibility (2026-11-30, looks only, both modes, NOT RELEASED: the owner is comparing the kinds; docs/NOTES.md
// "Unit visibility"). Three settings kept in rh-unitvis (?unitvis=classic / enhanced / competitive in the address wins):
//   classic: as before. enhanced: units lifted (dark and middle tones up, highlights kept), their team colour brighter
//   and more saturated, a floor under them at night, and a faint team-colour edge. competitive: the same with a strong edge.
// All of it is done in gl.js's picture shader on the unit's own quad (GLR.ufx marks the pictures blit draws for a unit;
// the shader gets the team's index, the rest are uniforms set once a frame): no extra quads, textures or work per sprite.
// P.ell (variant E, a test only) adds a small team-colour ellipse on the ground under each unit: one more quad a unit, from
// one picture per team colour. The 2D way (?gl=off, no WebGL2) has no shader: Classic, plus B's outline for Competitive.
// Units are only ever touched while drawUnitBody draws them, so what is not drawn (fog, cloaked or submerged enemies,
// what a remote side does not see) gets nothing either.
const UNITVIS = (() => {
  // The owner's approved settings (2026-12-01): Enhanced = lighting +25%, the night floor, soldiers at 115%, team colour
  // TC2 (saturation +105%, brightness +35% on the team's own colour) and a faint edge; Competitive the same with a strong
  // edge. Vehicles and structures keep their size. ell (ground rings) stays a diagnostics-only experiment.
  const PRESETS = {
    classic: { lum: 1, sat: 0, tlum: 0, night: 0, edge: 0, ell: 0, inf: 1 },
    enhanced: { lum: 1.25, sat: 1.05, tlum: 0.35, night: 0.5, edge: 0.3, ell: 0, inf: 1.15 },
    competitive: { lum: 1.25, sat: 1.05, tlum: 0.35, night: 0.5, edge: 0.85, ell: 0, inf: 1.15 },
  };
  // OFFER: the Options setting shown in players' builds (the diagnostics build and ?unitvis= in the address show it
  // regardless). DEFAULT: what a device that never chose draws. Rolling back: OFFER false draws Classic everywhere,
  // whatever a device saved; DEFAULT 'classic' starts new devices on Classic. (docs/unit-visibility-release.md)
  const OFFER = true, DEFAULT = 'enhanced';   // (owner, 2026-12-01: released, Enhanced the default)
  const m = typeof location !== 'undefined' && /[?&]unitvis=(\w+)/.exec(location.search);
  const diag = typeof window !== 'undefined' && window.RH_BUILD && window.RH_BUILD.diag;
  const offered = !!(OFFER || diag || m);
  let mode = offered ? DEFAULT : 'classic';
  if (offered) try { const v = typeof localStorage !== 'undefined' && localStorage.getItem('rh-unitvis'); if (PRESETS[v]) mode = v; } catch (_) {}
  if (m && PRESETS[m[1]]) mode = m[1];
  const mi = typeof location !== 'undefined' && /[?&]infsize=([\d.]+)/.exec(location.search);   // (tests: one size for every kind)
  const U = { PRESETS, mode, offered, test: offered, P: Object.assign({}, PRESETS[mode], mi && +mi[1] >= 1 && +mi[1] <= 1.3 ? { inf: +mi[1] } : {}),
    // Saved on this device and in force at once: every frame reads P (nothing to rebuild, nothing kept per setting).
    set(k) { if (!PRESETS[k]) return; U.mode = k; U.P = Object.assign({}, PRESETS[k]); try { localStorage.setItem('rh-unitvis', k); } catch (_) {} },
    // (diagnostics experiments, this battle only: infantry size, team colour strength, ground rings)
    setInf(k) { U.P.inf = k; },
    // Enhanced and Competitive need the WebGL picture shader; the 2D way (?gl=off, no WebGL 2, or WebGL given up) draws
    // Classic, and Options says so rather than showing the chosen kind as if it were in force.
    supported() { return typeof GLR !== 'undefined' && !!GLR.on && !GLR.paused && !(GLR.ready && G && G.ground && !GLR.ready()); },
    // The soldiers' drawn size now (1 when the kind is not in force): selection, taps, brackets and badges follow it.
    infK() { return U.P.inf !== 1 && U.supported() ? U.P.inf : 1; },
    // (per team and edge on/off, made once: no objects made per unit per frame)
    fx: [],
    // (flags for gl.js: 1 an edge, 2 sharp sampling for a picture drawn larger, 4 no colour work: a dying soldier's picture)
    fxFor(team, edge, sharp) { const f = (edge ? 1 : 0) | (sharp ? 2 : 0), i = team * 8 + f; return U.fx[i] || (U.fx[i] = { team, edge: f }); },
    plainSharp: { team: 0, edge: 6 },
  };
  return U;
})();
// Soldiers' pictures are marked (s.inf) so blit can draw them P.inf larger wherever they are drawn: alive, dying, on a
// parachute, a pilot, boarding (models.js is not changed: the baked sprites' check hashes it).
if (typeof infSprite === 'function') { const orig = infSprite; infSprite = function (u, pal, frame) { const s = orig(u, pal, frame); if (s) s.inf = true; return s; }; }
let blitFx = null, blitEll = null, infK = 1;   // (blitEll: the unit whose ground ellipse blit draws, over its shadow and under it)   // (drawUnitBody: what blit marks the unit's own pictures with, for gl.js)
const ellPics = new Map();   // team colour and size -> its ground ellipse (variant E); a few colours x a few sizes, made once
function unitEllipse(g, u) {
  if (u.cls === 'air' || u.chute > 0 || (u.def.sub && !u.exposed)) return;
  const t = G.teams[u.team], col = t && t.pal ? t.pal.light : '#ffffff';
  const r = Math.max(4, Math.round((u.cls === 'inf' ? 7 : u.def.r + 4) * UNITVIS.P.ell)), key = col + '|' + r;
  let P = ellPics.get(key);
  if (!P) {   // at 2 px a world px (a circle on the ground: the view's own transform lays it flat)
    const Q = 2, n = (r + 1) * 2 * Q, c = mkCanvas(n, n), x = c.getContext('2d'), m = n / 2;
    x.fillStyle = col; x.globalAlpha = 0.28; x.beginPath(); x.arc(m, m, r * Q, 0, 7); x.fill();
    x.globalAlpha = 0.9; x.strokeStyle = col; x.lineWidth = Q * 1.5; x.beginPath(); x.arc(m, m, r * Q - Q * 0.75, 0, 7); x.stroke();
    ellPics.set(key, P = c);
  }
  const h = r + 1, up = g.upright, sm = g.imageSmoothingEnabled;
  g.upright = false; g.imageSmoothingEnabled = false;   // (flat on the ground; unsmoothed so it joins the units' run of quads)
  g.drawImage(P, u.x - h, u.y - h, h * 2, h * 2);
  g.upright = up; g.imageSmoothingEnabled = sm;
}
function blit(g, s, x, y, shadow, on) {
  if (DIAG.flags.noshadow) shadow = false;   // (diag.js isolation: no cast shadows)
  const ol = blitOutline ? outlineOf(s, blitOutline) : null;
  if (g.upright && g._upright) {
    const m = g.getTransform(), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f;
    // Hull, turret and shadow translate together. Round the offsets so the pieces keep their alignment.
    const fractional = typeof GLR !== 'undefined' && GLR.unitSubpixel;
    const R = frameRound, px = on ? on[0] + R(X - on[2]) : fractional ? X : R(X), py = on ? on[1] + R(Y - on[3]) : fractional ? Y : R(Y);
    g.upright = false; g.setTransform(1, 0, 0, 1, 0, 0);
    const k = s.inf && typeof GLR !== 'undefined' && GLR.ufxOk ? UNITVIS.P.inf : 1;
    if (k !== 1) {   // a soldier drawn larger round his feet (the anchor); unsmoothed, sharp-sampled by gl.js (look only)
      const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
      if (shadow !== false && s.sh) { g.globalAlpha = 0.45; g.drawImage(s.sh, px + R(s.sox * k), py + R(s.soy * k), picW(s.sh) * k, picH(s.sh) * k); g.globalAlpha = 1; }
      if (blitEll) { g.setTransform(m); unitEllipse(g, blitEll); blitEll = null; g.setTransform(1, 0, 0, 1, 0, 0); g.upright = false; }
      if (ol) g.drawImage(ol.img, px + R(ol.ox * k), py + R(ol.oy * k), picW(ol.img) * k, picH(ol.img) * k);
      if (typeof GLR !== 'undefined' && GLR.ufxOk) GLR.ufx = blitFx ? UNITVIS.fxFor(blitFx.team, blitFx.edge & 1, true) : UNITVIS.plainSharp;
      g.drawImage(s.img, px + R(s.ox * k), py + R(s.oy * k), picW(s.img) * k, picH(s.img) * k);
      if (typeof GLR !== 'undefined') GLR.ufx = null;
      g.imageSmoothingEnabled = sm;
      g.setTransform(m); g.upright = true;
      return [px, py, X, Y];
    }
    if (shadow !== false && s.sh) { g.globalAlpha = 0.45; g.drawImage(s.sh, px + R(s.sox), py + R(s.soy)); g.globalAlpha = 1; }
    if (blitEll) { g.setTransform(m); unitEllipse(g, blitEll); blitEll = null; g.setTransform(1, 0, 0, 1, 0, 0); g.upright = false; }
    if (ol) g.drawImage(ol.img, px + R(ol.ox), py + R(ol.oy));
    if (blitFx) { GLR.ufx = blitFx; g.drawImage(s.img, px + R(s.ox), py + R(s.oy)); GLR.ufx = null; } else g.drawImage(s.img, px + R(s.ox), py + R(s.oy));
    g.setTransform(m); g.upright = true;
    return [px, py, X, Y];
  }
  if (shadow !== false && s.sh) {
    g.globalAlpha = 0.45;
    g.drawImage(s.sh, Math.round(x + s.sox), Math.round(y + s.soy));
    g.globalAlpha = 1;
  }
  if (blitEll) { unitEllipse(g, blitEll); blitEll = null; }
  if (ol) g.drawImage(ol.img, Math.round(x + ol.ox), Math.round(y + ol.oy));
  if (blitFx) { GLR.ufx = blitFx; g.drawImage(s.img, Math.round(x + s.ox), Math.round(y + s.oy)); GLR.ufx = null; } else g.drawImage(s.img, Math.round(x + s.ox), Math.round(y + s.oy));
}

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------
const TERRAIN_MINI = ['#2f3d23', '#5a4c37', '#1c2a14', '#5e5a52', '#4a6a8a', '#6b5a3e'];
const TERRAIN_MINI_SNOW = ['#c9d1dd', '#8c8782', '#2a3d30', '#62646c', '#34506c', '#9a9ca0'];   // (bridges: concrete grey)
// The minimap colours of the map being played; snowy() is true on a winter map.
const snowy = () => !!(G && mapTheme(G.mapId) === 'snow');
const terrainMini = () => (snowy() ? TERRAIN_MINI_SNOW : TERRAIN_MINI);

// BLENDER:grass begin
const GRASS_TILE = '3604566691156946956972323324955082125125930058373887603784047320550081557326588436896233766804042876101636203587889744310775003216454276855425452494735231114527853610127226687427476045573514013703615754945999897416207964362386588349997346968462042322485450023673259400113436222524301116941117011532575742065380255256320063126877655287998474831165067210863024652227477269301303426588511485611594320397411115204506140111251117245856205686432814677200151012134208856321602785547266117350024532247576883315627597268244572775856001153020441370226221051271082304640255570158453742120663156452675196303217733354440597500115747566424840039528977585885363497461111666356017775688410486263744066452756630152768755007165377378920596011115775634605974120462483940086320178647986697233777544200127648664013453497799435664074374434952441516669942392754678869026452111124812005269241535006947631665104572013145959998741343563881447788769445747420153954653876569215240743977777885584871772592202011519762023195534400186842642954662563400074362426602412115414158516796068411101667560356244868550124542505468977066678867701240552158778875964455104746440366667014757317652726438667003047325625569440445204596534359763219774930043023198637554725692668202315210028159888100423156040553414622369452038337965995692326224277755441423555028512169941113889636600430011268568977838706467330043511280059557141208874455698630111398500285868976874634457413888574112102795634421780430599747899215310044672333061487784678520164543402139638472586777321789504123854144489963038864593389459763523567834265250579012605343566183024735453602641103671451537430654062040378667452762321015598810424441374727652584102827897572395131024655860630661538862446979641438723346303602216585122569565400455030257515476700421437644101221554695887449606300062823146599500136044731732084219667757701336384252872957000052644404267666531163426772240238022866881630025406706388896579639631355017501717403437434158963131372379482414353461268655247242598765648675078717899921111503295595233598504318868850603344538990220634343198741123465438995896573542298436241475416895536655007728013013441685334111011741866998594564885001267298361532231174635505656840464011248751188270333497720783175032943124947267154436664001978361878763243165385654764741018965610888626666230011146570233864516435402249716552140055333301867832637007984470476365525673432084005370284545102791025663760084964025379997533300310214713655083226980053475569344501397102210635824157455676688560350356811277750584612846043014886437954374643441352487476543244000138516404870310664689816473540147850068646423496687842462445747331059210327874056347800351377466356500899408045105629633656799886786211028651031665529548855005678443336043154504554364445039863100449786977111048188446847029524576763474380454466377356030205122753401359789824327078791146545862863554165544092276602474776540110581356743335268422354665633307426414467673401468247852465140016251464366628627284540997001353515124721461633837847336563575677739622336594214770355736643642353266600866431115754668435486501176525476205764461394305275455415460506400251322363797533602441177280414247711159762735225568456062757345799201546001577487675212345687854489951474662400777431247434616129975504045002756755364819321537025589985013814013559807646474179387242447100681199587460116493015979700598886011725115563474351149747653555550337533645481302226423446877745833242790411352675595554324167205777940499742445303444029530492184045362007369511311688787614413468832005623151355875054767625336940015611200635877772667553630230295656802412545257542042237338766206286061157511471384245460029893601115645726641663172767155799801129657425466552670110177100620332512113543560835564247860185677550084501565413303461158321622960011161325713436622255914579511355361357777768967500126486456467677424521472302325898386777642238710155027203264225453764694014620101962374269956764477489496346624661664857872643234663840050526697842965851043025685726524640564124237683225565374595328699797403105956386623759588938752706677320888734588601005602768251448654564666959610560001443121854466257340457912487789466366641139966182043801626532138361068544146854131825532687555181132284004276164043232647547541034720532686651003213488566899282702845100008321840922679437115344151964265847574038264787973035124663891153556801674101436682045052665318821395454869532413343536071235762376326748155778964147510763867200052700134573656000512734687628730398405767210146863460457314555220521124771064605604457687545221572049576478968237359326469666345736303255987679316013506362295116954635652301363487230201202697425832697536624741630650101123564329590046505756520265347664012554464403861774249572543461025790627032664854046474446953533456524987977754136777464208500012333474778674505568324675452274212204620375496337494012873267201389941460285005381514387703726268999649583841289793346576272530022653368893345237663242302139895035157775446227747774115274224100448730246782078679674669037475373604055116173229936574661703351457413568376289633530123224464232078779345820398414750577502454311413794691720566331867428234626921069636644085478769999686230114484362136195572689001156013114221979981065018852352455956567733147352566315313346768061772245877899864866202397462189379843300233834512083393243382014834777742445775977085401970000278684782114763633652772204244874566577899858405416665315770479999624994202549757241530640245603786259762610527849540761005663111774348200659855546009966357157325869656887555063134040295413479486305963016182042357432611665027773455124103145388027541151133173841229362396953775748132364854208544567787736854081254449965995783027311577702531271055142931899005703053142141393255442424346439877138974669944633534194578936470487970527047460376874146888750412253490977565015312805117422649464625654603023850313788510278561815273745999876735061389677993679767695733885351471126173515778334498402374240156553142478543002501417757310304504505999679988446064325632497305553241455468776877975872559257367635173464051384480056651514221620111143348930032010139675385434160066247338267740332267017153342225557315930335359635721265357520172543336524378673820004426621013220111886151274301153069703544405576221260464456702554801123153283692039505114166735310245873342706841336555825259521045166100169333259131254396150077873646805147437336136233165536410010353130789361588756513457297201278994177446564855238989844360250363110272033628400251485385599504799659766720256841166406634201157511359940656966578462447797412799520739795269303476176435601401527220550515623311575311516464440059727888201158434784074223015951401388577846165670334059911111997335535544890037616585577554214781772115435310014165457064152231025437061011167655866767352057470141799885414388401432733301179558622214487705965557128385454556952385518553573431344860731717500001640520112551176896360254855400361798445454742052313014120657401115324654582253617254260001119620254478611070041122883843169821316216405041037950773414626554012874966838588611736034145663047502417999956996684448213455201264513213590633712731273352455569753350264160341648358166655678998775776446662443637950465534431541863366046885663445268693336556645521526812862038779976968262165524512552775129883614835564465895365624072430144393703754011541439351754339997510517873251253366519003745277122735974733071455250141816125001560141490301770667643995433563750150283202523215301115609856049814646789166626584112787115340165225377997356325014557445273250017055036443017874156124774624227457202465536001530013276437650079887554779866984951007980176500550313776826724420468677217457101465521202803379557146432658360035493477562636017101421944698542174652146022142389784455531288011930011697871583173676453185640379778435239537957175301354736532166623465609543823110133055599752559865474221330476986753130844305943357247539327656999963577995960687368962598031164003502685257782328588867556015201713523556539987133542646205233223963404772137214436892481181430188204111372107265357105940211486753012971016653269644668510226016308003520067553253546340270336642616426733112561249203266138201436500114534883571530157610223616410038830345421677200427301550754099887113631699003154502443101027434427061232601473310294647568385321015579636215231687844266271424798685765476672002180048667945939975535739875545964313533311445303474422477211876550697284471335211156323958863342184653520836477521810138557630416303796464588734862413714648842366123000006555422451220033138578795752475732661334420232673106766785148004433374437556564554415250033163351046626385200555587133628864211154779103777500131157771596621699710931172233334817301474455922154610163636694363688550673400631531252491254303711545255343101115567573241247731810395747687970025518533885423256336417424349198985000239973111413457604775026237989755944554276143461705531012256943437452064046524317751853453140046678945622124673265642462965731123388001523730556586461256561135986401746344676654323840141446123360674355658620114668076465710065772775454347863241335628942010602672175897000536253461423465364751208351157312444231836155696531514800544678600235685621006766784676498401394101375762368245642236899779716525354232421658461122264476311484342128156548440514832136454261134554589952245993026233552124103920047404945661898649599857954133950655453105863116111853350012384364833382770402001211455479201166863085620397464512600600251176111227037645254275561138345974793122430230142102270352926511148963464407557718873140647201680311245730740148131602439763405411112443476357546289656101246897964801331795433321254645217630560167656266663437333369515994722735765832507357791302134747114963500019356656604678762370116678987566263302343501169964432449464600397678852286986451499235916046052232712063554564204731386101956311470125794343267913300161275446246463132657543339585204464417596564463252465800423227554641675110151821604213554511455463746789687633033352472218354001910365305693402168755734484855778856596455455260483285011410174405565782204204527002326764528411547744677996128602521434565345479644682678468331533542666749104312136967105798777335902553632074051646692062013564435565640620231196501426584416454530201414573484797405873273501503447695657651343468860678556046164681445873454954868220412123477373404613221466653553000174556436900583621789840294069406659958134386755533867657149983122572271387503043654219716462434101405378893018564302725303872001495758639204478546073710756960026477534851976815545342260139820464454413018623533874234896300430016033957551125754656473106831026643201175425551550529746466443243433213656344066734279735398305657996573172452431658304173027325773357885600026345033755105730418041012649610367313258832553540125241139634245795562469674437862469643687312145149106043701466357556133248521164564101878637600382457677737215534556425675725511360011188573388934816419955263736642445722310654743332489620341115683542118170477248532016693246611203654454454612634467074981546421048349564666357441294576319362343146123537692555444793301353385833600255522455252769957827564560428246710031744997879574543291021450476182472977312686413574806311771377229300323359567753735704384024588867677123112574461726207343366630245864179997225644530340676574565605652431467538331743235864374585300541580261238588989753273343886984210377774169950353011769702947621766685238777643533561543576101620023896787338346548745534931013300421201661897615179851015823732571341953683320050129076569161300452433821874445589841645225177638776579864474131144477544601132030794056701783641212520212750012897236224255131210460465799835145402359431735574588954792215256378367654743336765788770055006763554004648768036002140134401810174665430432015053433245328594142585205937117147849925404836546768301011393817235189743550535111699541127267163430498621283213740349966206233142698985575354652255465625356535447139803073568789758414131475742234895061404031118680003321688652336425106403303701481042072040669988993875076245652675755513151454798330559557684696337259532376466877257433440263557554124277260279987291362209006899993773514533036905769273378676467223230433113939125995677885987435950302202425534423594586787644041597989753311725607237162076387999513303041359232824756045753761144002500127466189483608989564586688112517000540129852242059750535417735634677323297676460169823372125111446996601796231222644167682007011122557694904174694426401751345737468221492685410395355524035630013150051560284737763420321152532641654319569652466636787421681001125197108501659643670046321584065656249766985109730357700114101442300435643558773124110433217303156556618763241825064002338967157230522069523485723644142059872689645974468456154014566210175172285314761233470143151043292695558476156182647007221644443316664458654172049865585415247612695063655098411154743833007045142542896874224111365613435710854489996444851686756710043044844577773010339973583174539375042183682783043674851111445239576778777140615894558443405811840657576022996656306765699545602822445163279551162089770183636683495142401418585453653111132526560410364400555287853457843056127329799749274515696225863561043002654131152195739745833130076252650254761222055338455102322346532623637496415035501254348662367643732686779763542976221211653731112765025651489974095481451423664688534788535553273542145008768046435876552998593100044496444610266522238648612439085401147236520105462106465764677838711370005754397742601227522364421171453647934346256751250752612745861667610167440254339642480642012162067411045541700167635657810203654343019472455227498836058410632316125564672077943504780137447814044563463620133298511508520220230534510445674543322899379304165444174661603761575116240152868320022151312569668776385151388626406253667237305410370603269833200242434435432318530435680769223866430678849835567565687738862788510011444065250178753200425174575656676516498783315937586622976370376134647412297441378771544757467414638695433013783736503316205700314464340300566963141526796517009526217625451395205989549678983451378146248430102434836407749310341279576312797667970021070451042166997768124465145687620562675170474026117926964531776962648542610778598999811033174286124484623435930122499212598876478505154224630102460575830032785633014314837130186046267211332678401395105117536235968376736744464297120343269300021525654111451678570553423444355737736301137990462425265532102667434030300214493015764211474384159246747763332073498422975482044313111876411463384405767104028177718221011499902575385245434554253733106051121750548774105467765553191175620026747775479997553885113578766328976178468860130998732265211333799997735771040247456008142466025962854578634546826427895533323676575619027875446623346434034668267753243677302555164445564263226241469357667705578200071332721269569746554977644943060699699400131930342258687726743036414899992359412159997831305974698613445641551733794688886578101668743564677895578517874536126237769553214538664023393595999762376453324500547353745735336337996603360244373118375497762551558204797630615665957820123634560152265863101124672283143959699694156797680065521797684425840046784674251187842323720386604586769982034103826672386315433474156316470522740001244887864257864662903577831751779754421465355500513976152510468650661049886598257563664452542827557764026234240781458997346810111147504972425153629027665530601276965013766716799557834336059765016720465412501783346742654246995125820284644525598106986548530000546265550142536167543338554304556802417423787955459463630397537622201770012114466551634474652354202827501145456856244500597381003365698501305332386134896455254575079659324681165667215522496557202125863012233523477932527123041476642023263894145254025538984772775651331052316602264793278954098995565536540483562365201715578233159864213466683326437754420036304801341595441065203617896915559251240410558647710816621063430179552225464556206712740055576555448775573032593544516868407102276234124361495970782052760689862984203544028728057028103720589455292324635554740267758301548235320231763765534793882089568862433966732256748677426999212734486716501145589757735603195544302671279866557574434997847971641492227934281102735323999547731127647411708534729934539536624442540374531000679975999054420907767101767535254166353601377499787264596745885461177443353148631134';
const GRASS_TILE_N = 128;
// BLENDER:grass end
// The pixels of the ground for one map, before bridges and scenery: pixels(d, x0, y0, w, h) works out that part of
// the ground (world pixels) into d (RGBA). Plain arithmetic on the map's arrays, no canvas, so it also runs in the
// ground workers (groundWorkers); everything it uses must be listed there. Every pixel depends only on where it is.
// The whole-map preparation (noise, cliff cells) is done once, at the first call.
// theme: 'snow' paints winter: snow for grass, slush for dirt, icy shores, cold water, snowy ridges.
// mesas: a map's mesas as mesaTops gives them (Lakeside): no rock, scree or ridge shadow is painted on their level top.
// extra (mapExtra; Copper Bluffs): pads, a map's concrete pads [x, y, w, h] in cells (MAPS `pads`): weathered slabs with a
// dusty rim; smooth (MAPS `smoothGrass`): no rough patches in the grass (its picture's grass is even).
function groundPixels(terr, seed, roads, cliffs, fords, theme, hgt, mesas, extra) {
  const pads = extra && extra.pads, smoothGrass = !!(extra && extra.smooth);
  // extra.pack (the terrain pack, look.js TPACK): rocky banks instead of the surf line, and tracks only along their lines
  // (G.road), narrower than their dirt cells, their edges ragged and soft into the grass.
  const pack = !!(extra && extra.pack);
  const V5 = !!(extra && extra.v5);   // (V5 cliffs: scree under the rims and at their feet)
  const SCR = extra && extra.scree && extra.scree.d ? extra.scree : null;   // (V5 Phase 2: the scree tile)
  const V6 = !!(extra && extra.v6), BR6 = (extra && extra.bridges) || [];   // (V6: shorelines and water; the bridges' ends for their aprons)
  const V6P4 = !!(extra && extra.v6p4);   // (V6 Phase 4: shore polish)
  const V8 = !!(extra && extra.v8);   // (V8 Phase 1: grass and tracks, Copper Bluffs; tpack.js tpackV8For)
  const V83 = !!(extra && extra.v8p3);   // (V8 Phase 3: the tracks' finish)
  // (V8 Phase 3: where tracks meet: each track's end that lies on another track, worn into a ragged patch of bare ground)
  const JN8 = [];
  if (V83) for (const [li, line] of (roads || []).entries()) for (const p of [line[0], line[line.length - 1]]) {
    if (!p) continue;
    let best = 1e9;
    for (const [lj, o] of roads.entries()) if (lj !== li) for (let i = 1; i < o.length; i++) {
      const a = o[i - 1], b = o[i], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
      best = Math.min(best, Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y));
    }
    if (best < 12) JN8.push([p.x, p.y]);
  }
  let trk8 = false;
  const V6P2 = !!(extra && extra.v6p2), SH6 = extra && extra.shore6 && extra.shore6.d ? extra.shore6 : null;   // (V6 Phase 2; the V6 embankment tile when supplied)
  // V6 Phase 2: a rounded stone at (x, y) on a jittered grid of S px, radius rmin-rmax, kept where hash < keep: [dx, dy, tone] or null
  const roundStone = (x, y, S, keep, rmin, rmax, k0) => {
    const gi = Math.floor(x / S), gj = Math.floor(y / S);
    for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) {
      if (hsh6(i, j, k0) > keep) continue;
      const rad = rmin + hsh6(i, j, k0 + 1) * (rmax - rmin), cx = (i + 0.2 + 0.6 * hsh6(i, j, k0 + 2)) * S, cy = (j + 0.2 + 0.6 * hsh6(i, j, k0 + 3)) * S;
      const dx = (x - cx) / rad, dy = (y - cy) / (rad * (0.7 + 0.25 * hsh6(i, j, k0 + 4)));
      if (dx * dx + dy * dy < 1) return [dx, dy, hsh6(i, j, k0 + 5)];
    }
    return null;
  };
  // a stone lit from the upper left, warm orange-ochre (sandstone) or, now and then, a cooler grey-brown
  const ochre = (st, wet) => {
    const [dx, dy, tone] = st, lit = -(dx + dy) * 0.5, rim = dx * dx + dy * dy > 0.7;
    const b = tone < 0.14 ? [158, 146, 128] : tone < 0.55 ? [226, 162, 92] : tone < 0.85 ? [206, 142, 78] : [240, 194, 128];
    const m = (rim ? 0.6 : 1 + lit * 0.45) * (1 - wet * 0.25);
    return [b[0] * m, b[1] * m, b[2] * m];
  };
  // V6: a bridge end's apron: 1 on the approach (a disc about the deck's width round each end, ragged), 0 away
  const apronAt = (x, y) => { let a = 0; for (const [ax, ay, bx, by, bw] of BR6) for (const [ex, ey, dx, dy] of [[ax, ay, ax - bx, ay - by], [bx, by, bx - ax, by - ay]]) {
    const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, px = x - ex, py = y - ey, al = px * ux + py * uy, ac = Math.abs(-px * uy + py * ux);
    if (al < -6 || al > bw * 1.6) continue;
    const r = bw * 0.55 + (noise(P.N1, x, y) - 0.5) * 10 - Math.max(0, al) * 0.25;   // (narrowing into the track)
    a = Math.max(a, sm(Math.max(0, Math.min(1, (r - ac) / 7))));
  } return a; };
  // V6 Phase 2: a bridge's stone abutment at (x, y): pale dressed blocks on the approach, out to about the deck's width plus
  // a margin, a little beyond the deck's end, fading at its outer edge into the worn ground: [r, g, b, k] or null
  const abutAt = (x, y) => {
    for (const [ax, ay, bx, by, bw] of BR6) for (const [ex, ey, dx, dy] of [[ax, ay, ax - bx, ay - by], [bx, by, bx - ax, by - ay]]) {
      const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, px = x - ex, py = y - ey, al = px * ux + py * uy, ac = -px * uy + py * ux;
      const reach = bw * 0.85 + 6 + (hsh6(Math.floor(ac / 6), 7, 71) - 0.5) * 10, half = bw * 0.7 + (hsh6(Math.floor(al / 5), 9, 72) - 0.5) * 6 - Math.max(0, al - bw * 0.4) * 0.35;   // (broad at the deck, narrowing and breaking up into the track)
      if (al < -8 || al > reach || Math.abs(ac) > half) continue;
      const k = sm(Math.max(0, Math.min(1, (reach - al) / 12))) * sm(Math.max(0, Math.min(1, (half - Math.abs(ac)) / 5))) * (al > bw * 0.35 && hsh6(Math.floor(al / 7), Math.floor(ac / 8), 74) > 0.75 ? 0.3 : 1);   // (outer blocks fading and missing)
      const bu = Math.floor((al + 40) / 7), bv = Math.floor((ac + 40 + (bu & 1) * 4) / 8), j = Math.min((al + 40) % 7, 7 - (al + 40) % 7, ((ac + 40 + (bu & 1) * 4) % 8), 8 - ((ac + 40 + (bu & 1) * 4) % 8));
      const t = 0.9 + hsh6(bu, bv, 73) * 0.16, c = j < 0.8 ? [118, 110, 96] : [206 * t, 196 * t, 176 * t];
      return [c[0], c[1], c[2], k];
    }
    return null;
  };
  // V6: a sandstone slab here (a jittered grid of flat slabs 9-16 px, each its own warm tan, edges darker): [r, g, b] or null
  const slabAt = (x, y, keep) => {
    const S6 = 13, gx = Math.floor(x / S6), gy = Math.floor(y / S6);
    let d1 = 1e9, d2 = 1e9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = gx + i, b = gy + j, h1 = hsh6(a, b, 1), px = (a + 0.2 + h1 * 0.6) * S6, py = (b + 0.2 + hsh6(a, b, 2) * 0.6) * S6, d = Math.hypot(x - px, (y - py) * 1.3);
      if (d < d1) { d2 = d1; d1 = d; id = a * 7919 + b; } else if (d < d2) d2 = d;
    }
    if (hsh6(id, 3, 3) > keep) return null;
    const e = (d2 - d1) / 2, t = 0.85 + hsh6(id, 4, 4) * 0.3, lit = hsh6(id, 5, 5) > 0.5 ? 1.06 : 0.94;
    if (e < 0.9) return [62, 52, 40];   // (the joint between slabs)
    const base = hsh6(id, 6, 6) > 0.3 ? [204, 176, 132] : [178, 150, 112];
    return [base[0] * t * lit, base[1] * t * lit, base[2] * t * lit];
  };
  const hsh6 = (a, b, k) => { let v = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(k + 61, 1442695041); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  let CF = null;   // (V5: 1 on cliff cells, for a soft field round them)
  let CB = null;   // (V5: 1 on cliff cells only)
  const HGT_TOP = 20;   // (V5: ground this high is a plateau's top: no scree there)
  const TU = (extra && extra.tune) || { trackHalf: 10.5, ruts: false, offTrack: 1, bank0: 0.16, bankPatchy: false, cliffFoot: false };   // (TERRAIN_TUNE)
  let trk = false, trkRut = 0;   // (this pixel is on a track: its own edge, no ragged noise; how much of a rut)
  let RD = null, RDW = 0;   // (the pack: distance to the nearest track, world px, on a 4 px grid, up to RD_MAX)
  const RD_MAX = 52;   // (the track's dirt cells reach a cell or so either side of its line: all of them are the track's)
  function roadDist() {
    RDW = Math.ceil(MAP * CELL / 4); RD = new Float32Array(RDW * RDW).fill(RD_MAX);
    for (const road of roads || []) for (const pt of road) {
      const gx = pt.x / 4, gy = pt.y / 4, R = RD_MAX / 4;
      for (let j = Math.max(0, Math.floor(gy - R)); j <= Math.min(RDW - 1, Math.ceil(gy + R)); j++) for (let i = Math.max(0, Math.floor(gx - R)); i <= Math.min(RDW - 1, Math.ceil(gx + R)); i++) {
        const dd = Math.hypot(i + 0.5 - gx, j + 0.5 - gy) * 4; if (dd < RD[j * RDW + i]) RD[j * RDW + i] = dd;
      }
    }
  }
  let wb = 0;
  const bankW = (fx, fy) => { let a = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) a += bil(P.water, fx + i * 0.8, fy + j * 0.8); return a / 25; };   // (V6: the water field spread about 1.6 cells)
  const bankAt = (fx, fy) => { let a = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) a += bil(P.water, fx + i * 0.85, fy + j * 0.85); return a / 9; };
  const rdAt = (x, y) => {
    const fx = Math.max(0, Math.min(RDW - 1.001, x / 4 - 0.5)), fy = Math.max(0, Math.min(RDW - 1.001, y / 4 - 0.5)), i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, q = j * RDW + i;
    return (RD[q] * (1 - a) + RD[q + 1] * a) * (1 - b) + (RD[q + RDW] * (1 - a) + RD[q + RDW + 1] * a) * b;
  };
  const snow = theme === 'snow', marsh = theme === 'marsh';
  // A 256-colour era look: a handful of tones per surface, picked with dithered noise.
  // Winter: snow in cold blue shades, the tracks trodden to grey slush, frosted stony shores, dark icy water.
  // Fen (marsh): olive grass, dark peaty mud, murky green-brown water, and its shallows (fords) weed and mud, not stones.
  // RA2: the temperate ground at Red Alert 2's level of detail (branch claude/ra2-models, 2026-11-28; original work, made
  // from a study of how RA2's temperate tiles read, nothing copied): bright, saturated grass in clumps with light tufts and
  // a few flowers, patches of rough ground with pebbles, warm tan dirt with stones, a drier worn rim where grass meets
  // dirt, pale sand and brighter water. Snow and fen maps keep their own palettes.
  const RA2 = !snow && !marsh && !!extra;   // (this private build: the RA2 ground on the terrain pack's maps only (Copper Bluffs: mapExtra); others as before)
  const GRASS = snow ? [[156, 166, 184], [178, 188, 204], [198, 207, 220], [216, 223, 233], [234, 239, 246]] : marsh ? [[34, 40, 24], [42, 50, 28], [52, 60, 32], [62, 69, 38], [78, 82, 46]]
    : !RA2 ? [[30, 40, 24], [38, 50, 29], [46, 60, 34], [56, 70, 40], [70, 84, 48]] : [[46, 84, 28], [56, 98, 32], [66, 112, 36], [78, 126, 40], [92, 140, 46], [108, 154, 56]];   // RA2: a clear mid-green, flat (owner: the yellow in the reference was a blast's light)
  const EARTH = snow ? [[98, 94, 92], [116, 112, 108], [134, 130, 126], [152, 150, 148]] : marsh ? [[48, 40, 30], [60, 50, 36], [72, 61, 44], [86, 73, 52]]
    : !RA2 ? [[66, 55, 39], [80, 67, 47], [96, 81, 57], [112, 95, 67]] : [[118, 94, 54], [138, 111, 64], [159, 129, 74], [176, 146, 88], [192, 162, 104]];   // RA2: soft light-brown earth, as in the owner's reference picture (2026-11-28; it replaced a golden sand)
  const SANDS = snow ? [[142, 148, 158], [162, 168, 178], [182, 189, 199]] : marsh ? [[78, 72, 52], [92, 85, 61], [106, 98, 70]] : !RA2 ? [[124, 111, 82], [140, 126, 94], [156, 142, 108]] : [[170, 152, 106], [188, 170, 122], [204, 188, 138]];
  const WATER = snow ? [[30, 48, 68], [38, 58, 80], [48, 70, 94], [60, 84, 108]] : marsh ? [[30, 42, 38], [36, 50, 44], [44, 59, 50], [54, 69, 58]] : !RA2 ? [[52, 80, 108], [62, 92, 122], [74, 106, 138], [90, 122, 154]] : [[20, 46, 104], [26, 58, 122], [34, 72, 140], [46, 88, 158]];   // RA2: deep, saturated blue
  const GRASSN = [[46, 66, 16], [64, 84, 20], [84, 102, 26], [104, 120, 32], [124, 136, 40], [146, 152, 54]];   // RA2 warm yellow-greens (blended; owner's side by side, 2026-11-28: ours were too cool and flat)
  const ROUGH = [[92, 100, 34], [112, 112, 44], [134, 120, 56], [156, 132, 70]];   // RA2 rough ground: dry grass and bare earth
  const STROKE = snow ? 0.5 : 0.95;
  const SOFT = typeof LOOK_SOFT !== 'undefined' && LOOK_SOFT;   // (look.js test; in the workers, from their constants line)   // snow shows the blade tile only as soft wind ripples
  // Remaster prototype (RM_GROUND, ?remaster=terrain): tones blended rather than stepped, the blade strokes and the per-pixel
  // grain cut to about a third, and more of the broad (40 and 160 px) noise, so the ground reads as broad patches of grass
  // and earth at playing zoom instead of a dense dither. Off: every pixel as before.
  const RG = typeof RM_GROUND !== 'undefined' && RM_GROUND;
  const pickTone = RG ? (pal, v) => {
    const t = Math.max(0, Math.min(pal.length - 1.001, v * pal.length - 0.5)), i = Math.floor(t), f = t - i, a = pal[i], b = pal[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  } : (pal, v) => pal[Math.max(0, Math.min(pal.length - 1, Math.floor(v * pal.length)))];
  const GS = RG ? 0.36 : 1, SPK = RG ? 0.3 : 1;   // (the blade strokes' and the grain's share)
  const sm = (t) => t * t * (3 - 2 * t);
  const seedH = Math.imul(seed | 0, 1442695041);
  const speck = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seedH; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let P = null;   // the whole-map preparation
  function prepare() {
    const r = rng(seed);
    // Cell-centre fields, sampled bilinearly so dirt and shorelines blend across cells.
    const dirt = new Float32Array(NCELLS), water = new Float32Array(NCELLS);
    const ford = new Float32Array(NCELLS);   // shallow fords (fixed-layout maps): a stony creek bed under clear water
    for (let i = 0; i < NCELLS; i++) { dirt[i] = terr[i] === 1 ? 1 : 0; water[i] = terr[i] >= 4 ? 1 : 0; ford[i] = fords && fords[i] ? 1 : 0; }
    const nearFlag = new Uint8Array(NCELLS);
    for (let cy = 0; cy < MAP; cy++) for (let cx = 0; cx < MAP; cx++) {
      let f = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const x = cx + ox, y = cy + oy;
        if (x < 0 || y < 0 || x >= MAP || y >= MAP) continue;
        if (dirt[y * MAP + x]) f |= 1;
        if (water[y * MAP + x]) f |= 2;
        if (ford[y * MAP + x]) f |= 4;
      }
      nearFlag[cy * MAP + cx] = f;
    }
    const grid = (s) => { const w = Math.ceil(WORLD / s) + 2, a = new Float32Array(w * w); for (let i = 0; i < a.length; i++) a[i] = r(); return { a, w, s }; };
    const N1 = grid(10), N2 = grid(40), N3 = grid(160), N0 = RA2 ? grid(5) : null;
    P = { dirt, water, ford, nearFlag, N0, N1, N2, N3, cliff: cliffs ? cliffCells(terr, cliffs) : null,
      tile: Uint8Array.from(GRASS_TILE, (c) => c.charCodeAt(0) - 48) };   // grass tone values 0-9; the size is a power of two
  }
  function noise(N, x, y) {
    const fx = x / N.s, fy = y / N.s, x0 = fx | 0, y0 = fy | 0, w = N.w, a = N.a;
    const tx = sm(fx - x0), ty = sm(fy - y0);
    const p = a[y0 * w + x0], q = a[y0 * w + x0 + 1], s = a[(y0 + 1) * w + x0], t = a[(y0 + 1) * w + x0 + 1];
    return (p + (q - p) * tx) * (1 - ty) + (s + (t - s) * tx) * ty;
  }
  function bil(arr, fx, fy) {
    const x0 = Math.max(0, Math.min(MAP - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(MAP - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - x0)), ty = Math.max(0, Math.min(1, fy - y0));
    const a = arr[y0 * MAP + x0], b = arr[y0 * MAP + x0 + 1], cc = arr[(y0 + 1) * MAP + x0], dd = arr[(y0 + 1) * MAP + x0 + 1];
    return (a + (b - a) * tx) * (1 - ty) + (cc + (dd - cc) * tx) * ty;
  }
  // The grass tile between its pixels (HD ground): column u, row v, in world pixels.
  function tileAt(u, v) {
    const TM = GRASS_TILE_N - 1, tile = P.tile, u0 = Math.floor(u), v0 = Math.floor(v), a = u - u0, b = v - v0;
    const r0 = (v0 & TM) * GRASS_TILE_N, r1 = ((v0 + 1) & TM) * GRASS_TILE_N, c0 = u0 & TM, c1 = (u0 + 1) & TM;
    return (tile[r0 + c0] * (1 - a) + tile[r0 + c1] * a) * (1 - b) + (tile[r1 + c0] * (1 - a) + tile[r1 + c1] * a) * b;
  }
  // RA2: pebbles and small stones on an S-px grid, about `keep` of the grid's cells holding one; [dx, dy, tone] inside one.
  function pebble(x, y, S, keep) {
    const gi = Math.floor(x / S), gj = Math.floor(y / S);
    for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) {
      if (speck(i * 3 + 1, j * 5 + 2) > keep) continue;
      const rad = 0.7 + speck(i * 3 + 2, j * 5 + 3) * 1.3, cx = (i + 0.2 + 0.6 * speck(i * 3 + 3, j * 5 + 4)) * S, cy = (j + 0.2 + 0.6 * speck(i * 7 + 3, j * 5 + 9)) * S;
      const dx = (x - cx) / rad, dy = (y - cy) / (rad * 0.75);
      if (dx * dx + dy * dy < 1) return [dx, dy, speck(i * 3 + 5, j * 5 + 6)];
    }
    return null;
  }
  // A pebble drawn on colour col: lit from the upper left, a dark rim; or the stone's shadow just below-right of it.
  function stoneOn(col, x, y, S, keep, tint) {
    const st = pebble(x, y, S, keep);
    if (st) {
      const [dx, dy, tone] = st, lit = -(dx + dy) * 0.5, rim = dx * dx + dy * dy > 0.6;
      const b = [[118, 110, 96], [138, 130, 114], [156, 148, 130], [126, 116, 104]][Math.floor(tone * 4)];
      const m = rim ? 0.66 : 1 + lit * 0.4;
      return [b[0] * m * tint, b[1] * m * tint, b[2] * m * tint];
    }
    if (pebble(x - 0.9, y - 0.9, S, keep)) return [col[0] * 0.64, col[1] * 0.64, col[2] * 0.7];
    return col;
  }
  // Paints world pixels (X0, Y0, w x h) into d, RGBA w x h. K (HD ground): K x K pixels per world pixel, d (w K) x (h K);
  // everything smooth is sampled at each small pixel's middle (x, y: world, fractional) and the grain (speck, the grass
  // blades, crests) is worked out on the fine grid (xi, yi), so the ground gets finer detail, not bigger blocks. K 1: as before.
  // Concrete pads: slabs of about half a cell, each its own tone of grey, with dark joints, cracks, stains and moss, and a
  // rim of trodden dust round the edge (the owner's map picture). Painted over the ground.
  function paintPads(d, X0, Y0, w, h, K) {
    const hs = (a, b, k) => { let v = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(k + 77, 1442695041); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
    const W = w * K;
    for (const [px0, py0, pw, ph] of pads) {
      const ax = px0 * CELL, ay = py0 * CELL, bx = (px0 + pw) * CELL, by = (py0 + ph) * CELL, RIM = pack ? 3 : 5;
      if (bx + RIM < X0 || ax - RIM > X0 + w || by + RIM < Y0 || ay - RIM > Y0 + h) continue;
      for (let yi = Math.max(Y0 * K, Math.floor((ay - RIM) * K)); yi < Math.min((Y0 + h) * K, Math.ceil((by + RIM) * K)); yi++) {
        const y = (yi + 0.5) / K;
        for (let xi = Math.max(X0 * K, Math.floor((ax - RIM) * K)); xi < Math.min((X0 + w) * K, Math.ceil((bx + RIM) * K)); xi++) {
          const x = (xi + 0.5) / K, q = ((yi - Y0 * K) * W + xi - X0 * K) * 4;
          const out = Math.max(ax - x, x - bx, ay - y, y - by);   // > 0 outside the slab
          const wob = (hs(Math.floor(x / 3), Math.floor(y / 3), 5) - 0.5) * 3;
          if (out > 0) {   // the dusty rim, fading out
            const k = Math.max(0, 1 - (out + wob) / RIM) * 0.75;
            if (k > 0) { d[q] += (172 - d[q]) * k; d[q + 1] += (146 - d[q + 1]) * k; d[q + 2] += (96 - d[q + 2]) * k; }
            continue;
          }
          const S = pack ? 16 : 12, sx = Math.floor((x - ax) / S), row = Math.floor((y - ay) / S), off = row & 1 && !pack ? S / 2 : 0;   // (the pack: square slabs in a grid, as in the target picture)
          const sx2 = Math.floor((x - ax + off) / S), u = (x - ax + off) - sx2 * S, v = (y - ay) - row * S;
          const tone = 92 + hs(sx2, row, 1) * 34 + (hs(xi, yi, 2) - 0.5) * 14;   // each slab its own grey, grain over it
          let r = tone, g = tone * 0.99, b = tone * (pack ? 1.0 : 0.96);   // (the pack: a neutral grey)
          const joint = Math.min(u, S - u, v, S - v);
          if (joint < 0.9) { r *= 0.55; g *= 0.55; b *= 0.55; }
          else if (joint < 1.6) { r *= 1.1; g *= 1.1; b *= 1.1; }   // a lit edge
          const cr = Math.abs(((x - ax) * 0.7 + (y - ay) * 0.4 + hs(sx, row, 3) * 40) % 23 - 11.5 + (hs(Math.floor(x), Math.floor(y), 4) - 0.5) * 2);
          if (cr < 0.5 && hs(sx2, row, 6) > 0.55) { r *= 0.6; g *= 0.6; b *= 0.6; }   // cracks on some slabs
          const st = hs(Math.floor(x / 7), Math.floor(y / 7), 8);
          if (st > 0.86) { r *= 0.8; g *= 0.84; b *= 0.72; }   // stains
          if (joint < 2 && hs(xi >> 1, yi >> 1, 9) > (pack ? 0.93 : 0.8)) { r = r * 0.6 + 70 * 0.4; g = g * 0.6 + 96 * 0.4; b = b * 0.6 + 40 * 0.4; }   // moss in the joints
          if (out > -2 - wob) { const k = pack ? 0.15 : 0.4; r += (150 - r) * k; g += (128 - g) * k; b += (88 - b) * k; }   // dust on the edge
          d[q] = r; d[q + 1] = g; d[q + 2] = b;
        }
      }
    }
  }
  // A plateau's rim (mesas): no rock ridge painted there, its crags are the rock (and, any: within the rim at any height)
  const flushAt = mesas && mesas.length && hgt ? (x, y, any) => mesas.some((m) => (m.f ? m.top + bil(m.f, x / CELL - 0.5, y / CELL - 0.5) : Math.hypot(x / CELL - m.x, y / CELL - m.y)) < m.r + 1 && (any || TU.cliffFoot || bil(hgt, x / CELL - 0.5, y / CELL - 0.5) >= m.T - 1.5)) : null;
  function pixels(d, X0, Y0, w, h, K = 1) {
    if (!P) prepare();
    const { dirt, water, ford, nearFlag, N1, N2, N3, tile } = P, TM = GRASS_TILE_N - 1;
    let p = 0;
    for (let yi = Y0 * K; yi < (Y0 + h) * K; yi++) {
      const y = K === 1 ? yi : (yi + 0.5) / K - 0.5, fy = y / CELL - 0.5;
      for (let xi = X0 * K; xi < (X0 + w) * K; xi++, p += 4) {
        const x = K === 1 ? xi : (xi + 0.5) / K - 0.5, fx = x / CELL - 0.5;
        const n3 = noise(N3, x, y), hh = RG ? 0.5 + (noise(N1, x, y) * 0.12 + noise(N2, x, y) * 0.5 + n3 * 0.38 - 0.5) * 1.3 : noise(N1, x, y) * 0.35 + noise(N2, x, y) * 0.45 + n3 * 0.2;
        const sp = speck(xi, yi);
        // Grass: the Blender blade tile gives the strokes. Two lookups (the second turned on its side and shifted)
        // are mixed by slow noise, so the 128-pixel repeat does not show. (HD: the blades between the tile's pixels, their
        // contrast put back (smoothing them flattened it), and a finer copy of the tile, half size, mixed in for small blades.)
        const ms = Math.max(0, Math.min(1, (n3 - 0.4) / 0.2));
        let gt;
        if (K === 1) { const tA = tile[(y & TM) * GRASS_TILE_N + (x & TM)], tB = tile[((x + 53) & TM) * GRASS_TILE_N + ((y + 29) & TM)]; gt = (tA + (tB - tA) * ms) / 9; }
        else {
          const tA = (tileAt(x, y) - 4.5) * 1.7 + 4.5, tB = (tileAt(y + 29, x + 53) - 4.5) * 1.7 + 4.5, fA = tile[((yi + 71) & TM) * GRASS_TILE_N + ((xi + 17) & TM)];
          gt = ((tA + (tB - tA) * ms) * (1 - HD_FINE) + fA * HD_FINE) / 9;
        }
        let col, rough = 0;
        if (RA2) {   // clumps (darker hollows, lighter tops), the blades, light tufts, rough patches, flowers, pebbles
          // Natural grass (owner: RA2's "just look more real"): olive greens blended smoothly (no banding) by noise at four
          // scales, the blades, dry yellow-tan patches, darker clumps, and specks of bare earth.
          const cl = noise(P.N0, x, y), cl2 = noise(P.N0, y, x), n2b = noise(N2, y, x), n3b = noise(N3, y, x);
          const v = Math.max(0, Math.min(0.999, 0.18 + hh * 0.42 + (cl - 0.5) * 0.4 + (gt - 0.5) * 0.36 + (sp - 0.5) * 0.22));
          const f = v * (GRASSN.length - 1), i0 = Math.floor(f), a = f - i0, c0 = GRASSN[i0], c1 = GRASSN[i0 + 1];
          col = [c0[0] + (c1[0] - c0[0]) * a, c0[1] + (c1[1] - c0[1]) * a, c0[2] + (c1[2] - c0[2]) * a];
          const dry = sm(Math.max(0, Math.min(1, (n2b * 0.6 + n3b * 0.4 - 0.52) / 0.16))) * (0.55 + (cl2 - 0.5) * 0.6);
          // (no dry yellow patches: the owner's reference picture, 2026-11-28, is an even grass)
          if (cl2 > 0.82 && sp > 0.5) col = [col[0] * 0.78, col[1] * 0.82, col[2] * 0.76];          // a dark clump
          if (sp > 0.985 - dry * 0.04) col = sp > 0.996 ? [138, 116, 84] : [96, 80, 56];             // bare earth
          rough = smoothGrass ? 0 : sm(Math.max(0, Math.min(1, (noise(N3, y, x) * 0.7 + noise(N2, y, x) * 0.3 - 0.72) / 0.08)));   // (rarer: the reference picture has little of it)
          if (rough > 0) {
            const r = pickTone(ROUGH, (cl - 0.5) * 1.2 + (gt - 0.5) * 0.6 + (sp - 0.5) * 0.5 + 0.45);
            col = [col[0] + (r[0] - col[0]) * rough, col[1] + (r[1] - col[1]) * rough, col[2] + (r[2] - col[2]) * rough];
            if (rough > 0.5) col = stoneOn(col, x, y, 5, 0.22, 1);
          }
          if (noise(N2, x, y) > 0.62 && rough < 0.3 && sp > 0.9965) col = sp > 0.9984 ? [236, 214, 92] : [232, 230, 216];   // flowers
        } else {
          col = pickTone(GRASS, hh * 1.1 - 0.12 + (gt - 0.5) * STROKE * GS + (sp - 0.5) * 0.1 * SPK);
          if (sp > (RG ? 0.998 : 0.992)) col = GRASS[4];
        }
        const near = nearFlag[Math.min(MAP - 1, Math.max(0, Math.round(fy))) * MAP + Math.min(MAP - 1, Math.max(0, Math.round(fx)))];
        trk = false; trkRut = 0; trk8 = false;
        const ap6 = V6 && BR6.length ? apronAt(x, y) : 0;   // (V6: a bridge's approach)
        let dv = near & 1 ? bil(dirt, fx, fy) + (hh - 0.5) * 0.3 + (sp - 0.5) * (SOFT ? 0.03 : 0.12) : 0;
        if (pack && roads && roads.length) {   // (the pack: near a track, the dirt is the track itself, about 14 px wide, along its line: not its stair-stepped cells)
          if (!RD) roadDist();
          const rd = rdAt(x, y);
          if (rd < RD_MAX - 2) {
            const half = TU.trackHalf + (noise(N1, x, y) - 0.5) * 6 + (noise(P.N0, x * 2 % WORLD, y) - 0.5) * 3;   // (V2: 10.5, about 60% wider than V1's 6.5; the tune: 16)
            const edge = sm(Math.max(0, Math.min(1, (half - rd) / 8)));   // (a longer fade into the grass)
            let k = edge;
            if (TU.ruts) {   // (the tune: two wheel ruts, grass between them and along the shoulders, a little worn)
              const rr = Math.abs(rd - half * 0.45) / (half * 0.26);
              const rut = sm(Math.max(0, Math.min(1, 1.25 - rr + (noise(N2, x, y) - 0.5) * 0.5)));
              k = Math.max(rut * edge, edge * 0.05 * noise(N1, x * 2 % WORLD, y));   // (between them: grass, barely worn)
              if (V83 && !(ap6 > 0.3)) {   // (V8 Phase 3: wider, its width drifting more; three wheel ruts each side of the middle that
                // wander (none parallel; now and then one crosses another), one of them coming and going (a branch); grass in
                // tongues down the middle, in patches between the ruts and along the edges; where tracks meet, worn bare ground)
                const W = WORLD, h8 = half + 3 + (noise(N1, x * 0.18 % W, y * 0.18 % W) - 0.5) * 18;
                const ragE = (noise(N2, x * 1.7 % W, y) - 0.5) * 12 + (noise(P.N0, x, y * 1.3 % W) - 0.5) * 6;
                const e2 = sm(Math.max(0, Math.min(1, (h8 + ragE - rd) / 8)));
                const cen = sm(Math.max(0, Math.min(1, 1 - rd / (h8 * 0.22)))) * (noise(N1, x * 1.3 % W, y * 0.9 % W) > 0.45 ? 0.7 : 0.25);
                const mid = rd > h8 * 0.12 && rd < h8 * 0.8 ? sm(Math.max(0, Math.min(1, (noise(N2, x * 1.1 % W, y * 1.1 % W) - 0.46) / 0.2))) * 0.6 * (0.6 + 0.4 * noise(P.N0, x * 0.3 % W, y * 0.3 % W)) : 0;
                const tuft = sp > 0.86 && noise(N1, y, x) > 0.4 ? 0.5 : 0;
                const eg = rd > h8 * 0.72 ? sm(Math.max(0, Math.min(1, (noise(P.N0, x * 2 % W, y * 2 % W) - 0.5) / 0.2))) * 0.55 : 0;
                k = Math.max(0, e2 - tuft - cen - mid - eg) * (0.82 + 0.18 * noise(N2, y, x));
                const rutAt = (o, NN, s) => { const off = o + (noise(NN, x * 0.2 % W, y * 0.2 % W) - 0.5) * 0.6, rr = Math.abs(rd - h8 * off) / (h8 * 0.045 + 0.6); return sm(Math.max(0, Math.min(1, 1 - rr))) * s; };
                const gate = noise(N2, x * 0.8 % W, y * 0.8 % W) * 0.7 + 0.3, br = sm(Math.max(0, Math.min(1, (noise(P.N0, x * 0.07 % W, y * 0.07 % W) - 0.55) / 0.15)));
                let ru = Math.max(rutAt(0.27, N1, gate), rutAt(0.62, N2, gate * 0.9), rutAt(0.45, P.N0, br * 0.8), rutAt(0.1, N2, br * 0.6));
                let jw = 0; for (const [jx, jy] of JN8) { const jd = Math.hypot(x - jx, y - jy), R = h8 * 1.7 + (noise(N1, x * 1.4 % W, y * 1.4 % W) - 0.5) * 12; if (jd < R + 8) jw = Math.max(jw, sm(Math.max(0, Math.min(1, (R - jd) / 8)))); }
                if (jw > 0) { k = Math.max(k, jw * (0.62 + 0.3 * noise(N2, x * 2.2 % W, y * 2.2 % W))); ru *= 1 - jw * 0.6; }   // (a junction: bare, ruts fading out)
                trkRut = ru * Math.max(e2, jw); trk8 = true;
              } else if (V8 && !(ap6 > 0.3)) {   // (V8: a worn earth track, not a pale band: its width changing slowly, ragged edges, grass
                // creeping in at the edges and in tongues down the middle, four faint wheel ruts, broken here and there)
                const h8 = half + (noise(N1, x * 0.22 % WORLD, y * 0.22 % WORLD) - 0.5) * 12;
                const ragE = (noise(N2, x * 1.7 % WORLD, y) - 0.5) * 9 + (noise(P.N0, x, y * 1.3 % WORLD) - 0.5) * 5;
                const e2 = sm(Math.max(0, Math.min(1, (h8 + ragE - rd) / 7)));
                const cen = sm(Math.max(0, Math.min(1, 1 - rd / (h8 * 0.2)))) * (noise(N1, x * 1.3 % WORLD, y * 0.9 % WORLD) > 0.48 ? 0.6 : 0.18);
                const tuft = sp > 0.9 && noise(N1, y, x) > 0.45 ? 0.45 : 0;
                k = Math.max(0, e2 - tuft - cen) * (0.85 + 0.15 * noise(N2, y, x));
                let ru = 0; for (const o of [0.3, 0.64]) { const rr = Math.abs(rd - h8 * o) / (h8 * 0.05 + 0.6); ru = Math.max(ru, sm(Math.max(0, Math.min(1, 1 - rr))) * (noise(N2, x * 0.8 % WORLD, y * 0.8 % WORLD) * 0.7 + 0.3)); }
                trkRut = ru * e2; trk8 = true;
              } else if (TU.roadPale) {   // (structural pass: the whole track one pale worn band, ragged edges, grass creeping in)
                const ragE = (noise(N2, x * 1.7 % WORLD, y) - 0.5) * 7 + (noise(P.N0, x, y * 1.3 % WORLD) - 0.5) * 4;
                const e2 = sm(Math.max(0, Math.min(1, (half + ragE - rd) / 6)));
                const tuft = sp > 0.94 && noise(N1, y, x) > 0.5 ? 0.35 : 0;
                k = Math.max(0, e2 - tuft) * (0.92 + 0.08 * noise(N2, y, x)); trkRut = rut * e2;
              }
              trk = true;
            }
            dv = 0.3 + k * 0.45;   // (the earth below fades in over the edge, ragged by its own noise: rag)
            if (k < 0.02) dv = 0;
            else if (!TU.ruts && k < 0.6 && sp > 0.6) dv = 0.3 + k * 0.15;   // (tufts of grass along the edges)
          }
        }
        if (pack && dv > 0.3 && !(RD && rdAt(x, y) < 18 + (TU.trackHalf - 10.5))) dv = 0.3 + (dv - 0.3) * (noise(N2, x, y) * 1.4 - 0.35) * TU.offTrack * (V8 ? 0.45 : 1);   // (V8: fewer bare patches off the tracks, as on the ramps)   // (the pack, V2: dirt away from the tracks only worn patches in the grass: less brown)
        if (ap6 > 0.02) { dv = Math.max(dv, 0.3 + 0.45 * ap6); if (ap6 > 0.3) trk = true; }   // (V6: the approach a pale worn apron joining the track to the deck)
        if (pack && pads && dv > 0) for (const [a, b, w, h] of pads) {   // (the pack: grass right up to a concrete pad, not a ring of dirt)
          if (fx > a - 2.2 && fy > b - 2.2 && fx < a + w + 1.2 && fy < b + h + 1.2 && !(RD && rdAt(x, y) < 14)) { dv = 0; break; }
        }
        const rag = RA2 && dv > 0.2 && !trk ? (noise(N1, x, y) - 0.5) * 0.3 + (noise(P.N0, x, y) - 0.5) * 0.14 : 0;
        if (RA2 && dv + rag > 0.3) {   // RA2 (the owner's reference picture): bare earth fading into the grass over a short, ragged band
          const k = sm(Math.min(1, (dv + rag - 0.3) / 0.1));
          let e = pickTone(EARTH, hh * 1.0 + (noise(P.N0, x, y) - 0.5) * 0.4 + (sp - 0.5) * 0.3);
          if (trk8) {   // (V8: a muted earth, brown to ochre, darker in its ruts)
            e = pickTone(EARTH, 0.62 + (noise(P.N0, x, y) - 0.5) * 0.3 + (noise(N1, x * 0.5 % WORLD, y * 0.5 % WORLD) - 0.5) * 0.22 + (sp - 0.5) * 0.18);
            const rd2 = 1 - 0.34 * trkRut; e = [e[0] * rd2 * 0.97, e[1] * rd2 * 0.95, e[2] * rd2 * 0.9];
          } else if (trk && TU.roadPale) {   // (a pale, sun-dried track; its ruts only a shade darker)
            e = pickTone(EARTH, 0.88 + (noise(P.N0, x, y) - 0.5) * 0.3 + (sp - 0.5) * 0.25);   // (the palest earths: the track reads pale over the grass)
            const rd2 = 1 - 0.16 * trkRut; e = [e[0] * rd2 * 1.06, e[1] * rd2 * 1.04, e[2] * rd2 * 0.95];   // (its ruts a shade darker; sun-bleached)
          }
          col = [col[0] + (e[0] - col[0]) * k, col[1] + (e[1] - col[1]) * k, col[2] + (e[2] - col[2]) * k];
          if (k > 0.8 && sp > 0.985) col = col.map((c) => c * 0.8);   // a pebble now and then
        } else if (RA2 && SOFT) { /* (grass: as painted above) */ }
        else if (RG && dv > 0.34) {   // (remaster: a firmer edge, about 5 px, a darker trodden rim on the grass side, then smooth earth)
          const e = pickTone(EARTH, hh * 1.25 - 0.08 + (sp - 0.5) * 0.12), k = sm(Math.min(1, (dv - 0.34) / 0.1)), wear = 1 - 0.26 * Math.sin(Math.min(1, k * 1.6) * Math.PI);
          col = [(col[0] + (e[0] - col[0]) * k) * wear, (col[1] + (e[1] - col[1]) * k) * wear, (col[2] + (e[2] - col[2]) * k) * wear];
          if (sp > 0.988 && k > 0.9) col = [col[0] * 0.78, col[1] * 0.78, col[2] * 0.8];   // a pebble now and then
        } else if (SOFT && dv > 0.3) {   // (look.js test: grass fades into dirt over a band, worn and darker at the edge)
          let e = pickTone(EARTH, hh * 1.2 - 0.1 + (sp - 0.5) * 0.6 + (RA2 ? (noise(P.N0, x, y) - 0.5) * 0.5 : 0));
          const k = sm(Math.min(1, (dv - 0.3) / (RA2 ? 0.12 : 0.2))), wear = 1 - (RA2 ? 0.12 : 0.18) * Math.sin(k * Math.PI);
          if (RA2 && k > 0.5) e = stoneOn(e, x, y, 6, 0.3, 1.05);
          col = [(col[0] + (e[0] - col[0]) * k) * wear, (col[1] + (e[1] - col[1]) * k) * wear, (col[2] + (e[2] - col[2]) * k) * wear];
        } else if (!SOFT && dv > 0.42) col = RA2 ? stoneOn(pickTone(EARTH, hh * 1.2 - 0.1 + (sp - 0.5) * 0.6), x, y, 6, 0.3, 1.05) : pickTone(EARTH, hh * 1.2 - 0.1 + (sp - 0.5) * 0.6);
        const wv = near & 2 ? bil(water, fx, fy) + (hh - 0.5) * 0.22 + (V6P4 ? (noise(N1, x * 1.6 % WORLD, y * 1.6 % WORLD) - 0.5) * 0.14 + (noise(N2, y * 2.3 % WORLD, x * 2.3 % WORLD) - 0.5) * 0.06 : 0) : 0;   // (V6 Phase 4: the drawn bank line wanders a little: paint only, the cells' water is the rules')
        if (wv > 0.5) {
          const crest = ((xi * 3 + yi * 7 + Math.floor(noise(N1, (x * 3) % WORLD, y) * 30 * K)) % (23 * K) === 0) && sp > 0.4;
          col = crest ? (snow ? [70, 94, 118] : marsh ? [84, 98, 86] : [150, 172, 190]) : pickTone(WATER, 0.9 - (wv - 0.5) * 1.6 + (hh - 0.5) * 0.5 + (sp - 0.5) * 0.4);
          if (V6 && !snow) {   // (V6: a sandy-green shallow by the shore, deepening to slate; a few slabs reaching into it)
            const sh6 = 1 - sm(Math.min(1, (wv - 0.5) / 0.22)), sc6 = [92, 100, 92];
            col = [col[0] + (sc6[0] - col[0]) * sh6 * 0.6, col[1] + (sc6[1] - col[1]) * sh6 * 0.6, col[2] + (sc6[2] - col[2]) * sh6 * 0.6];
            if (crest) col = [col[0] * 0.75 + 120 * 0.25, col[1] * 0.75 + 136 * 0.25, col[2] * 0.75 + 150 * 0.25];   // (crests faint)
          }
          if (V6P2 && !snow && wv < 0.575) {   // (Phase 2: a dark, wet, slightly glossy edge: wet ochre stones half under water, dark wet soil between, a glint here and there)
            const ws = roundStone(x, y, 7, 0.55, 2, 4.5, 81), e6 = 1 - (wv - 0.5) / 0.075;
            col = ws ? ochre(ws, 0.75) : [62 - e6 * 6, 58 - e6 * 6, 50 - e6 * 4];
            if (sp > 0.965 && (!ws || -(ws[0] + ws[1]) > 0.5)) col = [col[0] * 0.5 + 170 * 0.5, col[1] * 0.5 + 176 * 0.5, col[2] * 0.5 + 172 * 0.5];   // (a glint off the wet surface)
            if (wv > 0.55) col = [col[0] * 0.6 + 70 * 0.4, col[1] * 0.6 + 84 * 0.4, col[2] * 0.6 + 96 * 0.4];   // (under a film of water)
          } else if (V6 && !snow && wv < 0.56) { const sb = slabAt(x, y, 0.4); col = sb ? [sb[0] * 0.62, sb[1] * 0.64, sb[2] * 0.68] : stoneOn([70, 66, 58], x, y, 3.5, 0.6, 0.8); }   // (V6: wet slabs and stones at the edge, warm, not a grey outline)
          else if (wv < 0.545) col = marsh ? (sp > 0.35 ? [74, 70, 50] : [58, 56, 40]) : pack && !snow ? stoneOn([52, 56, 58], x, y, 4, 0.85, 0.75) : sp > 0.35 ? [178, 192, 198] : [120, 140, 156];   // surf (a fen: a muddy rim; the pack: wet stones at the water's edge)
          if (snow && wv < 0.6 + (hh - 0.5) * 0.25) col = sp > 0.25 ? [206, 222, 234] : [168, 190, 208];   // shelf ice along the shore
          const fv = near & 4 ? bil(ford, fx, fy) + (noise(N1, x, y) - 0.5) * 1.6 + (noise(N2, x, y) - 0.5) * 1.0 : 0;   // a ragged edge
          if (fv > 0.3 && marsh) {   // the fen's shallows: peaty mud under brown water, weed and duckweed, reeds standing in it
            const k = Math.min(1, (fv - 0.3) / 0.12), wn = noise(N1, x, y) * 0.6 + noise(N2, x, y) * 0.4;
            let sh = pickTone([[44, 50, 36], [52, 58, 40], [60, 66, 44], [70, 74, 48]], wn * 1.3 - 0.15 + (sp - 0.5) * 0.35);
            if (wn > 0.58 && sp > 0.55) sh = sp > 0.85 ? [96, 116, 52] : [78, 98, 46];   // duckweed and lily pads
            if (sp > 0.975) sh = [110, 104, 62];                                            // a reed's pale stem
            else if (sp > 0.955) sh = [36, 40, 28];
            col = [col[0] + (sh[0] - col[0]) * k, col[1] + (sh[1] - col[1]) * k, col[2] + (sh[2] - col[2]) * k];
          } else if (fv > 0.3) {   // the ford: a bed of rounded stones and sand under shallow water, with ripples
            const k = Math.min(1, (fv - 0.3) / 0.12), st = fordStone(x, y, seed);
            let sh;
            if (st) {   // a stone breaking the surface, lit from the upper left, wet and dark at its rim
              const [dx, dy, tone] = st, lit = -(dx + dy) * 0.5, rim = dx * dx + dy * dy > 0.62;
              const base = [[86, 80, 70], [104, 96, 84], [122, 114, 98], [96, 92, 86]][Math.floor(tone * 4)];
              const m = rim ? 0.62 : 1 + lit * 0.45;
              sh = [base[0] * m, base[1] * m, base[2] * m];
              if (!rim && lit > 0.35 && sp > 0.4) sh = [168, 160, 142];   // a dry, sunlit top
            } else {
              const bed = sp > 0.85 ? [70, 66, 58] : pickTone(SANDS, hh * 1.2 - 0.45 + (sp - 0.5) * 0.5);
              const shade = fordStone(x - 2, y - 2, seed) ? 0.6 : 1;   // stones shade the bed below-right of them
              sh = [(bed[0] + (80 - bed[0]) * 0.42) * shade, (bed[1] + (116 - bed[1]) * 0.42) * shade, (bed[2] + (138 - bed[2]) * 0.42) * shade];
              if (((xi * 2 + Math.floor(noise(N1, x, (y * 4) % WORLD) * 24 * K)) % (13 * K) === 0) && sp > 0.25) sh = [176, 196, 204];   // white water between the stones
            }
            col = [col[0] + (sh[0] - col[0]) * k, col[1] + (sh[1] - col[1]) * k, col[2] + (sh[2] - col[2]) * k];
          }
        } else if (V6P2 && !snow && !marsh && ap6 < 0.5 && (wb = bankW(fx, fy) + (hh - 0.5) * 0.12 + (noise(P.N0, x, y) - 0.5) * 0.1 + (noise(N2, y * 0.6 % WORLD, x * 0.6 % WORLD) - 0.5) * 0.18) > 0.1) {
          // V6 Phase 2: an irregular natural embankment in warm orange-ochre: big rounded stones and a few flat slabs, clustered
          // (a slow noise), smaller stones and gravel between, bare soil showing, grass pushing in in irregular tongues; the
          // band damp toward the water. With the V6 embankment tile (SH6) the tile carries the stones and gravel.
          const k6 = sm(Math.min(1, (wb - 0.1) / 0.12)), wet = Math.max(0, Math.min(1, (wv - 0.36) / 0.14)), inner = sm(Math.min(1, (wb - 0.18) / 0.2));
          const clus = noise(N1, x * 0.7 % WORLD, y * 0.7 % WORLD), soilN = noise(P.N0, y, x);
          let g6;
          let soil6 = 0;
          if (SH6) { const u = ((x % 160) + 160) % 160 * SH6.w / 160, v = ((y % 160) + 160) % 160 * SH6.h / 160, q = (Math.floor(v) * SH6.w + Math.floor(u)) * 3; g6 = [SH6.d[q], SH6.d[q + 1], SH6.d[q + 2]];
            if (V6P4) { const l6 = (g6[0] * 0.3 + g6[1] * 0.59 + g6[2] * 0.11) / 255; soil6 = Math.max(0, Math.min(1, (0.5 - l6) / 0.12)) * (g6[0] > g6[1] + 25 ? 1 : 0); }   // (the tile's dark brown soil, not its stones)
          }
          else {
            g6 = soilN > 0.5 ? [178 - (soilN - 0.5) * 40, 128 - (soilN - 0.5) * 30, 78 - (soilN - 0.5) * 20] : [192, 142, 88];   // (bare soil, warm)
            if (SCR && soilN < 0.62) { const u = ((x % 128) + 128) % 128 * SCR.w / 128, v = ((y % 128) + 128) % 128 * SCR.h / 128, q = (Math.floor(v) * SCR.w + Math.floor(u)) * 3; g6 = [SCR.d[q] * 1.06, SCR.d[q + 1] * 0.96, SCR.d[q + 2] * 0.8]; }   // (gravel, warmed)
            const big = inner > 0.1 && clus > 0.3 ? roundStone(x, y, 13, 0.42 + inner * 0.4, 3.5, 7.5, 91) : null;
            const sb = !big && inner > 0.3 && clus > 0.55 ? slabAt(x * 1.3, y * 0.9, 0.22) : null;
            const mid = !big && !sb ? roundStone(x + 3, y + 1, 7, 0.35 + inner * 0.3, 1.6, 3.2, 101) : null;
            if (big) g6 = ochre(big, wet);
            else if (sb) { const t2 = (sb[0] + sb[1] + sb[2]) / 600; g6 = [sb[0] * 1.08, sb[1] * 0.9, sb[2] * 0.7].map((v) => v * (0.85 + t2 * 0.2) * (1 - wet * 0.3)); }
            else if (mid) g6 = ochre(mid, wet);
            else g6 = [g6[0] * (1 - wet * 0.25), g6[1] * (1 - wet * 0.25), g6[2] * (1 - wet * 0.22)];
          }
          const grassIn = (noise(N2, x * 1.4 % WORLD, y * 1.1 % WORLD) - 0.35) * 1.4 - inner * 1.3 - wet * 0.6 + (sp - 0.5) * 0.3;   // (grass in irregular tongues, more at the outer edge)
          const kk = k6 * (1 - sm(Math.max(0, Math.min(1, grassIn / 0.25)))) * (1 - soil6 * 0.55 * (1 - wet));   // (V6 Phase 4: grass showing through the soil between the stones, away from the wet edge)
          col = [col[0] + (g6[0] - col[0]) * kk, col[1] + (g6[1] - col[1]) * kk, col[2] + (g6[2] - col[2]) * kk];
        } else if (V6 && !snow && !marsh && ap6 < 0.5 && (wb = bankW(fx, fy) + (hh - 0.5) * 0.12 + (noise(P.N0, x, y) - 0.5) * 0.08 + (noise(N2, y * 0.6 % WORLD, x * 0.6 % WORLD) - 0.5) * 0.14) > 0.1) {
          // V6: a natural rocky embankment, its width varying along the bank (the broad noise above): flat warm sandstone slabs
          // and big stones by the water, medium rocks, then pebbles and gravel (the V5 scree tile) thinning into the grass, with
          // grass tufts through it; no outline
          const k6 = sm(Math.min(1, (wb - 0.1) / 0.12)), wet = Math.max(0, Math.min(1, (wv - 0.34) / 0.16)), inner = sm(Math.min(1, (wb - 0.2) / 0.18));
          let g6 = col;
          if (SCR) { const u = ((x % 128) + 128) % 128 * SCR.w / 128, v = ((y % 128) + 128) % 128 * SCR.h / 128, q = (Math.floor(v) * SCR.w + Math.floor(u)) * 3; g6 = [SCR.d[q] * 1.02, SCR.d[q + 1] * 0.98, SCR.d[q + 2] * 0.92]; }
          else g6 = stoneOn(pickTone(EARTH, 0.6 + (sp - 0.5) * 0.3), x, y, 2.2, 0.5, 0.95);
          const sb = inner > 0.2 ? slabAt(x, y, 0.25 + inner * 0.35) : null;
          if (sb) g6 = sb; else if (inner > 0.4) g6 = stoneOn(g6, x + 2.1, y + 1.3, 5, 0.25 * inner, 1.05);
          const dk6 = 1 - wet * 0.3; g6 = [g6[0] * dk6, g6[1] * dk6, g6[2] * dk6 * 0.98];
          const tuft = sp > 0.78 && k6 < 0.85 && !sb;   // (grass through the gravel)
          if (!tuft) col = [col[0] + (g6[0] - col[0]) * k6, col[1] + (g6[1] - col[1]) * k6, col[2] + (g6[2] - col[2]) * k6];
        } else if (pack && !snow && !marsh && (near & 2) && (wb = bankAt(fx, fy) + (hh - 0.5) * 0.2 + (noise(P.N0, x, y) - 0.5) * 0.12) > TU.bank0) {
          // the pack: a rocky bank about a cell wide, damp earth and stones, darker toward the water (wb: the water field
          // spread out a cell, bankAt)
          const k = sm(Math.min(1, (wb - TU.bank0) / 0.14)) * (TU.bankPatchy && !TU.shoreGravel ? Math.max(wv > 0.42 ? 1 : 0, 0.35 + 0.65 * sm(Math.max(0, Math.min(1, (noise(N1, x, y) - 0.35) / 0.3)))) : 1), wet = Math.max(0, Math.min(1, (wv - 0.3) / 0.2));
          if (TU.shoreGravel) {   // (structural pass: one continuous embankment of grey-brown stones and gravel, its edge ragged into the grass)
            const kk = sm(Math.max(0, Math.min(1, (wb - 0.2 + (noise(N2, x, y) - 0.5) * 0.12) / 0.12)));
            let st = stoneOn([112 - wet * 30, 104 - wet * 28, 92 - wet * 22], x, y, 3.2 + (1 - wet) * 1.6, 0.78, 0.95 - wet * 0.2);
            st = stoneOn(st, x + 1.7, y + 0.9, 1.7, 0.5, 0.9 - wet * 0.15);
            col = [col[0] + (st[0] - col[0]) * kk, col[1] + (st[1] - col[1]) * kk, col[2] + (st[2] - col[2]) * kk];
          } else {
          const e = pickTone(EARTH, hh * 0.9 - 0.25 + (sp - 0.5) * 0.4), dk = 1 - wet * 0.35;
          let b = stoneOn([e[0] * dk, e[1] * dk, e[2] * dk], x, y, 4 + (1 - wet) * 2, 0.62 + wet * 0.33, 0.95 - wet * 0.2);
          if (TU.shoreGravel && b[0] === e[0] * dk) b = stoneOn(b, x + 1.3, y + 0.7, 2.2, 0.55, 0.9);   // (gravel between the stones)   // (V2: denser stones, so the bank reads as one rocky edge)
          col = [col[0] + (b[0] - col[0]) * k, col[1] + (b[1] - col[1]) * k, col[2] + (b[2] - col[2]) * k];
          }
        } else if (SOFT && wv > 0.3) {   // (look.js test: the shore's sand fades in from the grass)
          const sd = pickTone(SANDS, (wv - 0.36) * 4 + (sp - 0.5) * 0.7 * SPK), k = sm(Math.min(1, (wv - 0.3) / 0.1));
          col = [col[0] + (sd[0] - col[0]) * k, col[1] + (sd[1] - col[1]) * k, col[2] + (sd[2] - col[2]) * k];
          if (sp > 0.95 && k > 0.6) col = snow ? [96, 98, 104] : [92, 86, 74];
        } else if (wv > 0.36) {
          col = pickTone(SANDS, (wv - 0.36) * 4 + (sp - 0.5) * 0.7);
          if (sp > 0.93) col = snow ? [96, 98, 104] : [92, 86, 74];            // pebbles
        }
        if (V5 && cliffs && !snow && !(wv > 0.5)) {   // (V5: scree and fallen stones about the cliffs' feet, on the low ground only; under the rims too)
          if (!CF) {   // (1 on cliff cells, falling to 0 two cells out: the scree's reach; on the plateau's top none: CT)
            CF = new Float32Array(NCELLS);
            for (let cy = 0; cy < MAP; cy++) for (let cx = 0; cx < MAP; cx++) {
              let d = 9; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const a = cx + i, b = cy + j; if (a >= 0 && b >= 0 && a < MAP && b < MAP && cliffs[b * MAP + a]) d = Math.min(d, Math.hypot(i, j)); }
              CF[cy * MAP + cx] = Math.max(0, 1 - d / 2.4);
            }
          }
          const cf = bil(CF, fx, fy) + (noise(N2, x, y) - 0.5) * 0.35 + (noise(N1, x * 1.9 % WORLD, y) - 0.5) * 0.2, hh0 = hgt ? bil(hgt, fx, fy) : 0;
          if (!CB) { CB = new Float32Array(NCELLS); for (let i = 0; i < NCELLS; i++) CB[i] = cliffs[i] ? 1 : 0; }
          const onTop = hgt && hh0 > HGT_TOP && !(CB && bil(CB, fx, fy) > 0.55);   // (not on a plateau's top: only the low ground and the rim)
          const under = bil(CB, fx, fy) > 0.55;   // (on the cliff cells themselves; CF reaches 2.4 cells out)   // (under a rim: blocked ground, glimpsed only in a gully's floor: shaded sandstone rubble, never open-looking ground)
          const slope3 = extra && extra.v5p3 && !under && hh0 > 7;   // (Phase 3: the walkable slope under a rim (its ground ramps up to the plateau): grass with stones, as the target, not scree)
          if (slope3 && cf > 0.12) col = stoneOn(col, x, y, 5, 0.12, 0.95);
          if (cf > 0.12 && !onTop && !slope3) {
            const k = under ? 1 : sm(Math.min(1, (cf - 0.12) / 0.3)) * (extra && extra.v5p3 ? sm(Math.max(0, Math.min(1, (noise(N1, y * 0.37 % WORLD, x * 0.37 % WORLD) - 0.34) / 0.22))) : 1);   // (Phase 3: in patches along the feet, not a band along every cliff)
            let sc = pickTone(EARTH, 0.35 + (noise(P.N0, x, y) - 0.5) * 0.4 + (sp - 0.5) * 0.3);
            sc = under ? [sc[0] * 0.78, sc[1] * 0.62, sc[2] * 0.48] : [sc[0] * 0.86, sc[1] * 0.84, sc[2] * 0.82];
            if (SCR) {   // (Phase 2: the scree tile, 128 world px a repeat, its own light (stones lit from the upper left); darker under a rim)
              const u = ((x % 128) + 128) % 128 * SCR.w / 128, v = ((y % 128) + 128) % 128 * SCR.h / 128, q = (Math.floor(v) * SCR.w + Math.floor(u)) * 3, dk = under ? (extra && extra.v5p3 ? 0.92 : 0.72) : 1;   // (Phase 3: the blocked band at the foot shows as scree in light)
              sc = [SCR.d[q] * dk, SCR.d[q + 1] * dk, SCR.d[q + 2] * dk];
            } else {
              sc = stoneOn(sc, x, y, 3.6, 0.45 + k * 0.4, 0.95);
              sc = stoneOn(sc, x + 1.9, y + 1.1, 1.8, 0.4, 0.88);
            }
            col = [col[0] + (sc[0] - col[0]) * k, col[1] + (sc[1] - col[1]) * k, col[2] + (sc[2] - col[2]) * k];
          }
        }
        if (V6P2 && BR6.length && !(wv > 0.5) && !(extra && extra.abut6)) { const ab = abutAt(x, y); if (ab) col = [col[0] + (ab[0] - col[0]) * ab[3], col[1] + (ab[1] - col[1]) * ab[3], col[2] + (ab[2] - col[2]) * ab[3]]; }   // (Phase 2: the bridges' stone abutments)
        if (hgt && !(wv > 0.5)) {   // hills (look test): slopes toward the sun (the screen's upper left) lit, the others shaded
          const h0 = bil(hgt, fx, fy), gx = (bil(hgt, fx + 0.25, fy) - bil(hgt, fx - 0.25, fy)) / (CELL * 0.5), gy = (bil(hgt, fx, fy + 0.25) - bil(hgt, fx, fy - 0.25)) / (CELL * 0.5);
          // HILL_SHADE: how strongly (1: the first version; owner 2026-11-19: "too faint"). Lit slopes a little warmer,
          // shaded ones a little cooler.
          const HS = extra && extra.hs ? extra.hs : typeof HILL_SHADE !== 'undefined' ? HILL_SHADE : 1;   // (extra.hs: the terrain pack's own, 1.3)
          let lit = Math.max(-0.45 - 0.12 * (HS - 1), Math.min(0.4 + 0.1 * (HS - 1), (gx * 0.937 - gy * 0.351) * 4.2 * HS));
          if (TU.cliffFoot && cliffs && lit < -0.15) {   // (the tune: the steep ground under a cliff, showing between its crags, only lightly shaded: it read as black)
            const ci = Math.min(MAP - 1, Math.max(0, Math.round(fx))), cj = Math.min(MAP - 1, Math.max(0, Math.round(fy)));
            let nc = false; for (let j = -2; j <= 2 && !nc; j++) for (let i = -2; i <= 2; i++) { const a = ci + i, b = cj + j; if (a >= 0 && b >= 0 && a < MAP && b < MAP && cliffs[b * MAP + a]) { nc = true; break; } }
            if (nc) lit = -0.15 + (lit + 0.15) * 0.25;
          }
          if (TU.cliffSolid && flushAt && lit < 0 && flushAt(x, y, true)) lit = 0;   // (structural pass: under a plateau's rim, where the crags stand, the ground unshaded: a pixel's gap between crags shows grass, not a dark line)
          const k = (1 + lit) * (1 + h0 * 0.005 * HS), wt = HS > 1 ? lit * 0.12 : 0;
          col = [col[0] * k * (1 + wt), col[1] * k, col[2] * k * (1 - wt)];
        }
        d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 255;
      }
    }
    if (pads && pads.length) paintPads(d, X0, Y0, w, h, K);
    // (a traced mesa, f: how far outside its top each cell is, maps.js mesaField)
    const flush = flushAt;   // (the tune: none of a plateau's rim painted: its crags are the rock, and the painted ridge showed as black between them)
    if (P.cliff) paintCliffs(d, P.cliff, seed, snow, X0, Y0, w, h, flush, K);
    if (roads && roads.length && !TU.roadPale) paintRuts(d, roads, X0, Y0, w, h, K, TU.ruts ? TU.trackHalf * 0.45 / 5 : 1);   // (the pale track: its own faint ruts, no lines)
  }
  return { pixels };
}
// Baked sprites (tools/bake-sprites.js; here, not in models.js, whose text the bake's --check hashes): sheets of finished pictures in sprites/, loaded in the background and cut
// into the sprite cache, so the game does not render voxel models while you play. need(['allies0', ...]) loads those
// sheets (faction and team colour 0-2, or 'burnt'); a sprite not loaded yet, or not baked, is rendered as before. Only
// over http(s) and in the Windows app (a page opened from a file cannot read pictures back, which tests rely on).
const HDU = typeof location !== 'undefined' && /[?&#](?:motiontest[\w-]*-hdunits|hdunits=1)\b/.test(location.search + location.hash);
const HDU_RE = /^[ITt](?:mtank|rifle)allies/;   // (the Allied Medium Tank's hull and turret, the Rifleman: the motion test's side)
const hduStats = { n: 0, bytes: 0, ms: 0, cutMs: 0, texHd: 0, texSd: 0 };
const SpriteSheets = (() => {
  let man = null, manP = null, nmanP = null;
  const loaded = new Set();
  const ok = () => typeof location !== 'undefined' && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function' && typeof fetch === 'function'
    && !(typeof HEADLESS !== 'undefined' && HEADLESS);
  // Manifests are always checked with the server (cache: 'no-cache') and each sheet is asked for with its bake's hash in the
  // address, so a browser's cached sheet from an older bake is never cut with a newer manifest's layout (owner, 2026-11-21:
  // after 2026.11.21.3 moved 456 sprites in allies0, a phone drew its own units from the wrong spots: invisible).
  // HD (HD.on): sprites-hd/ and normals-hd/, the same layout with pictures of man.k pixels per world pixel; if they are
  // not there (an older copy of the files), the ordinary ones.
  // hdWant: HD sprites for this battle (setHd). Phones and tablets play battles of more than two sides with the ordinary
  // sprites even with HD on (owner, 2026-12-02: a 3 v AI's six colours are some 300 MB of HD pictures and normal maps, against
  // 75 MB; the phones' picture atlas emptied seven times as often, and garbled pictures came before the crashes). gen: bumped
  // at a switch, so a sheet still being cut for the other kind stops and keeps nothing.
  let dir = 'sprites/', ndir = 'normals/', hdWant = HD.on, gen = 0;
  const getMan = (d) => fetch(d + 'manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const manifest = () => manP || (manP = (async () => {
    dir = 'sprites/'; ndir = 'normals/';
    if (hdWant) { const m = await getMan('sprites-hd/'); if (m && m.k > 1) { dir = 'sprites-hd/'; ndir = 'normals-hd/'; return (man = m); } }
    return (man = await getMan('sprites/'));
  })());
  // HD sprites or the ordinary ones from now on; at a switch every picture is let go (baked or made in play: the two kinds
  // share keys, and the HD sprite() below makes pictures at HD.K only while hdWant) and the sheets asked for again (need).
  function setHd(on) {
    on = !!(on && HD.on);
    if (on === hdWant) return;
    hdWant = on; gen++; manP = null; nmanP = null; man = null; loaded.clear();
    spriteCache2.clear(); spriteAny.clear();
  }
  async function load(name) {
    const g0 = gen;
    const m = await manifest();
    if (gen !== g0) return;
    const sh = m && m.sheets.find((x) => x.file.split('.')[0] === name);
    if (!sh) return;
    const K = m.k || 1;
    const r = await fetch(dir + sh.file + '?h=' + m.hash);
    if (!r.ok) return;
    const bmp = await createImageBitmap(await r.blob());
    const cut = (x, y, w, h) => createImageBitmap(bmp, x, y, w, h);
    // With the WebGL renderer (gl.js), the sheet's normal maps too (tools/bake-normals.js: normals/, the same layout),
    // if they were baked from these very sprites: each picture's goes with it (img._nrm), so it is not worked out in play.
    let nbmp = null;
    if (typeof GLR !== 'undefined' && GLR.on) {
      const nm = await (nmanP || (nmanP = fetch(ndir + 'manifest.json', { cache: 'no-cache' }).then((x) => (x.ok ? x.json() : null)).catch(() => null)));
      const ns = nm && nm.sprites === m.hash && nm.sheets.find((x) => x.of === sh.file);
      if (ns) { const r2 = await fetch(ndir + ns.file + '?h=' + nm.hash).catch(() => null); if (r2 && r2.ok) nbmp = await createImageBitmap(await r2.blob()).catch(() => null); }
    }
    // A few at a time, so loading never holds up a frame. Cutting a picture is work on the page's own thread on iPhones
    // and iPads (three per sprite with WebGL: picture, normals, shadow), so while no battle is loading (the start menu,
    // where this begins) each slice gets a few milliseconds and the menu answers between them; a battle's Loading card
    // takes bigger slices.
    const one = async (e) => {
      if (gen !== g0 || spriteCache2.has(e[0])) return;
      // (all three cuts asked for at once: what they cost on this thread falls inside the slice that asked)
      const pi = cut(e[1], e[2], e[3], e[4]), pn = nbmp ? createImageBitmap(nbmp, e[1], e[2], e[3], e[4]) : null, ps = e.length > 7 ? cut(e[7], e[8], e[9], e[10]) : null;
      const s = { img: await pi, ox: e[5], oy: e[6] };
      s.img._ox = e[5]; s.img._oy = e[6];   // (uprightCtx)
      if (K > 1) s.img._k = K;
      if (pn) s.img._nrm = await pn;
      if (ps) { s.sh = await ps; s.sox = e[11]; s.soy = e[12]; s.sh._ox = e[11]; s.sh._oy = e[12]; if (K > 1) s.sh._k = K; }
      if (gen !== g0 || spriteCache2.has(e[0])) return;
      spriteCache2.set(e[0], s);
      const mk = e[0].slice(0, e[0].lastIndexOf('|'));
      if (!spriteAny.has(mk)) spriteAny.set(mk, s);
    };
    for (let i = 0; i < sh.sprites.length && gen === g0;) {
      const rush = typeof G !== 'undefined' && G && !G.paused, t0 = performance.now(), batch = [];
      while (i < sh.sprites.length && batch.length < 64 && (batch.length < 4 || performance.now() - t0 < (rush ? 24 : 5))) batch.push(one(sh.sprites[i++]));
      await Promise.all(batch);
      if (!rush) await new Promise((r) => setTimeout(r, 30));
    }
    if (bmp.close) bmp.close();
    if (nbmp && nbmp.close) nbmp.close();
    if (HDU && !(hdWant && dir === 'sprites-hd/') && gen === g0) await loadHdu(name, g0);
    if (RM.units && !HDU && !(hdWant && dir === 'sprites-hd/') && gen === g0) await loadRm(name, g0);
  }
  // Remaster prototype (?remaster=units; art.js RM): the few units of sprites-rm/ (tools/bake-sprites.js --rm: the HD bake's
  // pictures of the Allied Medium Tank, Rifleman, Ore Refinery and Construction Yard, 2x, soft shadows, with their normal maps
  // in normals-rm/) put over the ordinary ones once the ordinary sheet is in. One small sheet per colour (about 0.5 MB, the
  // normals 0.07 MB, shared by the colours), not the whole HD sheet. Same keys, offsets in world pixels (_k 2): drawn at the
  // same size, pivot and timing as the ordinary pictures. Not with HD sprites (they have these already).
  const rmMan = { p: null, n: null };
  async function loadRm(name, g0) {
    const St = RM.st, t0 = performance.now();
    const m = await (rmMan.p || (rmMan.p = getMan('sprites-rm/')));
    if (!m || !(m.k > 1) || gen !== g0) return;
    const sh = m.sheets.find((x) => x.file.split('.')[0] === name);
    if (!sh) return;
    const r = await fetch('sprites-rm/' + sh.file + '?h=' + m.hash).catch(() => null);
    if (!r || !r.ok) return;
    const blob = await r.blob(), bmp = await createImageBitmap(blob);
    let nbmp = null, nbytes = 0;
    if (typeof GLR !== 'undefined' && GLR.on) {
      const nm = await (rmMan.n || (rmMan.n = getMan('normals-rm/'))), ns = nm && nm.sprites === m.hash && nm.sheets.find((x) => x.of === sh.file);
      if (ns) { const r2 = await fetch('normals-rm/' + ns.file + '?h=' + nm.hash).catch(() => null); if (r2 && r2.ok) { const b2 = await r2.blob(); nbytes = b2.size; nbmp = await createImageBitmap(b2).catch(() => null); } }
    }
    St.bytes += blob.size + nbytes;
    const cut = (x, y, w, h) => createImageBitmap(bmp, x, y, w, h), t1 = performance.now();
    const px = (o) => (o && o.img ? o.img.width * o.img.height * (o.img._nrm ? 2 : 1) + (o.sh ? o.sh.width * o.sh.height : 0) : 0);
    for (const e of sh.sprites) {
      if (gen !== g0) break;
      const old = spriteCache2.get(e[0]);
      const s = { img: await cut(e[1], e[2], e[3], e[4]), ox: e[5], oy: e[6] };
      s.img._ox = e[5]; s.img._oy = e[6]; s.img._k = m.k;
      if (nbmp) s.img._nrm = await createImageBitmap(nbmp, e[1], e[2], e[3], e[4]);
      if (e.length > 7) { s.sh = await cut(e[7], e[8], e[9], e[10]); s.sox = e[11]; s.soy = e[12]; s.sh._ox = e[11]; s.sh._oy = e[12]; s.sh._k = m.k; }
      St.sprites++; St.tex += px(s) * 4; St.texSd += px(old) * 4;
      // (Map's own set: lookstructs.js refuses baked structure pictures unless the HD manifest says they were baked with its
      // models; this sheet was (manifest structs), so its Construction Yard and Ore Refinery are kept)
      const put = m.structs ? (M, k, v) => Map.prototype.set.call(M, k, v) : (M, k, v) => M.set(k, v);
      put(spriteCache2, e[0], s);
      const mk = e[0].slice(0, e[0].lastIndexOf('|'));
      if (!spriteAny.has(mk) || (old && spriteAny.get(mk) === old)) put(spriteAny, mk, s);
    }
    St.cutMs += performance.now() - t1; St.loadMs += performance.now() - t0;
    if (bmp.close) bmp.close();
    if (nbmp && nbmp.close) nbmp.close();
  }
  // Sprite detail test (#motiontest-default-hdunits, or ?hdunits=1, with HD off; 2026-12-03): the Medium Tank's and the
  // Rifleman's pictures (HDU_RE) come from the HD bake (sprites-hd/: models at 4x detail, pictures at 2x, soft edges and
  // shadows) and every other picture from the ordinary sheets, so the two can be judged side by side in the same frame. Best
  // in the desktop's 2x frame, where an HD pixel is a frame pixel. What it costs is kept in hduStats for the motion test's
  // card: the bytes fetched (the whole HD sheet and its normals: a real version would bake a small sheet of its own), the
  // time to cut the pictures and the texture memory of the pictures, normal maps and shadows, against the ordinary ones.
  async function loadHdu(name, g0) {
    const t0 = performance.now(), m = await getMan('sprites-hd/');
    if (!m || !(m.k > 1) || gen !== g0) return;
    const sh = m.sheets.find((x) => x.file.split('.')[0] === name), list = sh ? sh.sprites.filter((e) => HDU_RE.test(e[0])) : [];
    if (!list.length) return;
    const r = await fetch('sprites-hd/' + sh.file + '?h=' + m.hash).catch(() => null);
    if (!r || !r.ok) return;
    const blob = await r.blob(), bmp = await createImageBitmap(blob);
    let nbmp = null, nbytes = 0;
    if (typeof GLR !== 'undefined' && GLR.on) {
      const nm = await getMan('normals-hd/'), ns = nm && nm.sprites === m.hash && nm.sheets.find((x) => x.of === sh.file);
      if (ns) { const r2 = await fetch('normals-hd/' + ns.file + '?h=' + nm.hash).catch(() => null); if (r2 && r2.ok) { const b2 = await r2.blob(); nbytes = b2.size; nbmp = await createImageBitmap(b2).catch(() => null); } }
    }
    const St = hduStats; St.bytes += blob.size + nbytes;
    const cut = (x, y, w, h) => createImageBitmap(bmp, x, y, w, h), t1 = performance.now();
    for (const e of list) {
      if (gen !== g0) break;
      const old = spriteCache2.get(e[0]);
      const s = { img: await cut(e[1], e[2], e[3], e[4]), ox: e[5], oy: e[6] };
      s.img._ox = e[5]; s.img._oy = e[6]; s.img._k = m.k;
      if (nbmp) s.img._nrm = await createImageBitmap(nbmp, e[1], e[2], e[3], e[4]);
      if (e.length > 7) { s.sh = await cut(e[7], e[8], e[9], e[10]); s.sox = e[11]; s.soy = e[12]; s.sh._ox = e[11]; s.sh._oy = e[12]; s.sh._k = m.k; }
      const px = (o) => (o && o.img ? o.img.width * o.img.height * (o.img._nrm ? 2 : 1) + (o.sh ? o.sh.width * o.sh.height : 0) : 0);
      St.n++; St.texHd += px(s) * 4; St.texSd += px(old) * 4;
      spriteCache2.set(e[0], s);
      const mk = e[0].slice(0, e[0].lastIndexOf('|'));
      if (!spriteAny.has(mk) || (old && spriteAny.get(mk) === old)) spriteAny.set(mk, s);
    }
    St.cutMs += performance.now() - t1; St.ms += performance.now() - t0;
    if (bmp.close) bmp.close();
    if (nbmp && nbmp.close) nbmp.close();
  }
  let chain = Promise.resolve(), pending = 0;
  function need(names) {
    if (!ok()) return;
    for (const n of names) {
      if (loaded.has(n)) continue;
      loaded.add(n); pending++;
      chain = chain.then(() => load(n)).catch(() => {}).then(() => { pending--; });
    }
  }
  // ready(): every sheet asked for so far is in (ui.js holds a battle's start on it, briefly).
  // The addresses load() will fetch for these sheets (and their normal maps with WebGL): for the lobby's downloads (net.js Preload).
  async function urls(names) {
    if (!ok()) return [];
    const m = await manifest(), out = [];
    if (!m) return out;
    const nm = typeof GLR !== 'undefined' && GLR.on ? await (nmanP || (nmanP = fetch(ndir + 'manifest.json', { cache: 'no-cache' }).then((x) => (x.ok ? x.json() : null)).catch(() => null))) : null;
    for (const n of names) {
      const sh = m.sheets.find((x) => x.file.split('.')[0] === n);
      if (!sh) continue;
      out.push(dir + sh.file + '?h=' + m.hash);
      const ns = nm && nm.sprites === m.hash && nm.sheets.find((x) => x.of === sh.file);
      if (ns) out.push(ndir + ns.file + '?h=' + nm.hash);
    }
    return out;
  }
  return { need, urls, setHd, get hdWant() { return hdWant; }, get hd() { return hdWant && dir === 'sprites-hd/'; }, ready: () => pending === 0, get pending() { return pending; }, loaded: () => [...loaded], get manifest() { return man; }, get dir() { return dir; } };
})();
SpriteSheets.need(['allies0', 'soviets0', 'burnt']);   // the main colours, in the background from the start
// HD: a sprite not in the baked sheets (a damaged structure, a turret head, a structure going up) is rendered here at HD.K
// pixels per world pixel, with soft edges (not crisp) and a soft shadow; its offsets stay in world pixels. Not for what
// is painted into the ground (FLAT_PASS), which is at one pixel per world pixel. Nor in a battle using the ordinary
// sprites (SpriteSheets.hdWant false: phones in battles of more than two sides; owner, 2026-12-02: some 70 MB of pictures
// made in play at 2x in a 3 v 3 watched on an iPhone).
if (HD.on && typeof sprite === 'function') {
  const orig = sprite, K = HD.K;
  sprite = function (mkey, build, angle, fkey, opts) {
    if (FLAT_PASS || !SpriteSheets.hdWant) return orig(mkey, build, angle, fkey, opts);
    const o = Object.assign({}, opts), div = o.fit ? K : (o.scale || 1) * K;
    o.scale = (o.scale || 1) * K; o.fit = true; o.crisp = false;
    const s = orig(mkey, build, angle, fkey, o);
    if (!s || s._hd || !s.img || s.img._k || (typeof ImageBitmap !== 'undefined' && s.img instanceof ImageBitmap)) return s;   // (baked: as it is)
    s._hd = true;
    s.ox /= div; s.oy /= div; s.img._ox = s.ox; s.img._oy = s.oy; s.img._k = K;
    if (s.sh) {
      const sh = softShadow(s.sh, K);
      s.sox = s.sox / div - sh._pad / K; s.soy = s.soy / div - sh._pad / K;
      sh._ox = s.sox; sh._oy = s.soy; sh._k = K; sh._shade = s.sh._shade; s.sh = sh;
    }
    return s;
  };
}

// The baked ground (tools/bake-ground.js): the fixed maps' ground (maps traced from a design, `rows` in MAPS) painted
// once into pictures, grounds/<map>/<i>.webp in GROUND_SHEET squares (row by row) and grounds/<map>/preview.webp at a
// quarter size, so a battle shows pictures instead of painting the ground (makeGround). A map's entry in
// grounds/manifest.json is used only if its `key` matches the battle's ground (groundKey), so a changed layout falls
// back to painting until it is rebaked. Over http(s) and app: only, as SpriteSheets.
const GROUND_SHEET = 1024;
// V13 Phase 2 pilot (Copper Bluffs only, 2026-12-03; ?hdbake=0 to paint the HD ground live as before): the HD ground prebaked
// (tools/bake-ground.js --hd: grounds-hd/<map>/<i>.webp at HD.K pixels per world pixel, the crags' shadows, soft patches and
// dressing painted in as in the 1x bake), and on phones compressed for the GPU (tools/bake-etc.js --hd: <i>.etc, ETC2; gl.js
// stage 6 at K). Used only where its manifest's key matches the battle's ground, so a stale bake never shows; every other map
// paints its HD ground as before.
const GroundSheetsHD = (() => {
  let man = null;
  const on = typeof location !== 'undefined' && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function' && typeof fetch === 'function'
    && !(typeof HEADLESS !== 'undefined' && HEADLESS) && !/[?&#]hdbake=0\b/.test(location.search + location.hash) && typeof HD !== 'undefined' && HD.ground;
  if (on) fetch('grounds-hd/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => { man = m; }).catch(() => {});
  return { get manifest() { return man; }, ok: () => on && !!man };
})();
const GroundSheets = (() => {
  let man = null;
  const ok = () => typeof location !== 'undefined' && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function' && typeof fetch === 'function'
    && !(typeof HEADLESS !== 'undefined' && HEADLESS);
  if (ok()) fetch('grounds/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => { man = m; }).catch(() => {});
  // The addresses a battle on map id fetches for its ground (gl.js resStart, art.js makeGround), for the lobby's downloads
  // (net.js Preload): a phone's compressed sheets (tools/bake-etc.js), a computer's pictures, and the preview.
  function urls(id) {
    const m = ok() && man && man.maps && man.maps[id];
    if (!m || (typeof HD !== 'undefined' && HD.ground)) return [];
    const q = '?k=' + m.key + (man.code ? '.' + man.code : ''), dir = 'grounds/' + id + '/';
    const ext = m.etc && !(typeof GROUND_ROOMY !== 'undefined' && GROUND_ROOMY) ? '.etc' : '.webp';
    return [dir + 'preview.webp' + q].concat(Array.from({ length: m.files }, (_, i) => dir + i + ext + q));
  }
  return { get manifest() { return man; }, ok, urls };
})();
// Fixed maps paint the same ground every game (so it can be baked); generated maps vary it with the battle's seed.
function groundSeed(g) { return MAPS[validMap(g.mapId)].rows ? 0x2b1d5eed : g.seed; }
// A hash of everything the ground of battle g is painted from (the baked pictures are only used when it matches).
function groundKey(g, crag) {   // (crag: the crags' key, without what only the flat ground uses (V11 Phase 3's shade))
  let h = 0x811c9dc5 | 0;
  const num = (v) => { h = Math.imul(h ^ (v | 0), 16777619); };
  const str = (t) => { for (let i = 0; i < t.length; i++) num(t.charCodeAt(i)); };
  str(JSON.stringify(['live-trees', validMap(g.mapId), MAP, CELL, GROUND_TILE, GROUND_SHEET, groundSeed(g), mapTheme(g.mapId), MAPS[validMap(g.mapId)].bridge || '', g.bridges || []].concat(tpackMap(g.mapId) ? [mapExtra(g.mapId, true, crag)] : [])));   // (the terrain pack's maps only: others keep their keys)   // (pads, smooth grass: only maps with them)
  for (const a of [g.terr, g.road, g.cliff, g.ford]) { num(a ? a.length : -1); if (a) for (let i = 0; i < a.length; i++) num(a[i]); }
  if (g.hgt) for (let i = 0; i < g.hgt.length; i++) num(Math.round(g.hgt[i] * 16));   // (the hills: look test)
  { const HSk = hillShadeFor(g.mapId); if (g.hgt && HSk !== 1) num(Math.round(HSk * 100)); }   // (their shading's strength)
  if (RM_GROUND) str('remaster-ground-1');   // (?remaster=terrain: painted live, never a baked ground; off: the key as before)
  return (h >>> 0).toString(16);
}

// The ground painter for one map: paint(g, x0, y0, w, h, ox, oy) paints that part of the ground (world pixels) into
// g at (ox, oy): the pixels (groundPixels), then bridges and scenery on top (decorate). Every pixel depends only on
// where it is, so parts painted one by one fit together exactly (the ground tiles, makeGround). The scenery and
// bridges are prepared once, at the first paint. args: groundPixels' arguments (for the workers).
// bridgeKind: 'concrete', or timber when not given (`bridge` in MAPS).
// A map's mesas for groundPixels: where each is and its top's height (G.hgt units).
// (A traced mesa also carries its field, f, and top: maps.js mesaField.) mapExtra: its concrete pads and smooth grass.
function mesaTops(id) { return (MAPS[validMap(id)].mesas || []).map((m) => (m.mask ? { x: 0, y: 0, r: m.r, top: m.top || 0, f: mesaField(m), T: HG_MAX * (m.h || 1) } : { x: m.x, y: m.y, r: m.r, T: HG_MAX * (m.h || 1) })); }
// The composition and lighting tune (owner, 2026-11-29, toward the Copper Bluffs target picture; notes: "Terrain tune" in
// docs/NOTES.md). Every value in one place; ?tune=0 in the address puts back the look before it (the baked ground and crags
// are then not used, as their keys differ: painted in play).
const TERRAIN_TUNE_SET = (() => {
  const off = typeof location !== 'undefined' && /[?&]tune=0\b/.test(location.search);
  // (the structural pass, owner 2026-11-29: ?struct=0 for the tune without it)
  const st = !off && !(typeof location !== 'undefined' && /[?&]struct=0\b/.test(location.search));
  const S = { cliffSolid: st, cliffFacets: st, cliffRim: st, rimRocks: st, roadPale: st, shoreGravel: st, grassDetail: st ? 1 : 0 };
  return off ? { on: false, canopyW: 1, sizeGroups: false, grassGain: 1.3, grassVar: 0, moodShade: true, cliffLift: 1, cliffWarm: 0, cliffFoot: false, cliffShadowK: 1,
    cliffRocks: false, shoreRocks: false, trackHalf: 10.5, ruts: false, offTrack: 1, bank0: 0.16, bankPatchy: false, oreScale: 1, oreDouble: false, ...S }
    : { on: true,
      canopyW: 0.8,       // trees' canopies 80% as wide (src/tpack.js tpackScenery)
      sizeGroups: true,   // trees sized by a slow noise (groups of big trees, smaller ones between; art.js groundPainter)
      grassGain: 1.38,    // the grass texture's brightness (gl.js), 6% over 1.3
      grassVar: 0.12,     // slow light, dark and yellower drifts in the grass (gl.js), never brown
      moodShade: false,   // no darkening shade toward the screen's bottom (look.js TPACK_MOOD)
      cliffLift: 1.25,    // the cliff face 25% brighter (look.js cliffRock3D)
      cliffWarm: 1,       // warm orange and tan on its lit parts
      cliffFoot: true,    // no overhangs at the foot (they were black caves) and a lighter foot
      cliffShadowK: 0.6,  // the crags' cast shadow at 60% (look.js CLIFF_SA)
      cliffRocks: true,   // rock piles along cliff feet (art.js groundPainter)
      shoreRocks: true,   // rock piles and stones along the riverbanks
      trackHalf: 16,      // tracks' half width, world px (was 10.5)
      ruts: true,         // two wheel ruts with grass between
      offTrack: 0.45,     // dirt away from the tracks (plateau ramps) mostly grass
      bank0: 0.26,        // the earthy bank narrower...
      bankPatchy: true,   // ...and broken, so it is no brown outline
      oreScale: 1.2,      // gold crystals drawn 1.2x
      oreDouble: true,    // and each cell shows a second, shifted set (looks only: the ore in it is the same)
      // The structural pass (?struct=0 leaves it out):
      //  cliffSolid: a plateau's rim is one solid wall of rock (no grass gaps between columns; look.js cliffHeight)
      //  cliffFacets: broad, angular blocks of rock of varied width, depth and slope, not narrow columns (look.js cliffRock3D)
      //  cliffRim: the rim's top a mix of bare stone and the plateau's grass, not a dark green band
      //  rimRocks: rock piles on plateau rims too (raised with the ground: ui.js onHill)
      //  roadPale: the whole track a pale worn band, faint ruts, grass creeping in at the edges
      //  shoreGravel: more and smaller stones and gravel along the banks, no oversized piles
      //  grassDetail: small-scale tufts and patches in the grass, and a third layer against the repeat (gl.js)
      ...S };
})();
// (this private build: the tune on the terrain pack's maps only (Copper Bluffs); every other map gets the values from before it,
// as ?tune=0 gives. TERRAIN_TUNE_SET is the pack's own set, for what is only ever used on its maps (mapExtra, gl.js detail()).)
const TERRAIN_TUNE_OFF = { on: false, canopyW: 1, sizeGroups: false, grassGain: 1.3, grassVar: 0, moodShade: true, cliffLift: 1, cliffWarm: 0, cliffFoot: false, cliffShadowK: 1,
  cliffRocks: false, shoreRocks: false, trackHalf: 10.5, ruts: false, offTrack: 1, bank0: 0.16, bankPatchy: false, oreScale: 1, oreDouble: false,
  cliffSolid: false, cliffFacets: false, cliffRim: false, rimRocks: false, roadPale: false, shoreGravel: false, grassDetail: 0 };
// Lakeside's irregular cliff cells outline the ramp. A solid radial wall would cover
// open cells and leave some blocked ones looking walkable. Keep the original footprint.
const TERRAIN_TUNE_RIM = { ...TERRAIN_TUNE_SET, cliffSolid: false };
const packTune = (id) => MAPS[validMap(id)].grassRim ? TERRAIN_TUNE_RIM : TERRAIN_TUNE_SET;
const TERRAIN_TUNE = new Proxy({}, { get: (_, k) => (typeof G !== 'undefined' && G && !G.menuPreview && tpackMap(G.mapId) ? packTune(G.mapId) : TERRAIN_TUNE_OFF)[k] });
// (pack: the terrain pack's ground painting, the standard since 2026-11-29: rocky banks, narrow tracks; tune: TERRAIN_TUNE's
// ground values, in the ground's key, so baked pictures match only the tune they were made with)
// (V5 Phase 2: the scree tile itself rides along (the ground workers have no other way to it); groundKey uses mapExtra(id, true),
// which names it instead)
// (this private build: only the terrain pack's maps (Copper Bluffs, ported from claude/ra2-terrain-integration) have one;
// every other map paints and keys its ground as before)
const tpackMap = (id) => !!MAPS[validMap(id)].cliffTex;
// The hills' shading strength: the terrain pack's maps 1.3 (its branch's value), every other map look.js HILL_SHADE (2.2)
const TPACK_HILL_SHADE = (() => { const m = typeof location !== 'undefined' && (location.search || '').match(/[?&]hillshade=([0-9.]+)/); return m ? +m[1] : 1.3; })();
const hillShadeFor = (id) => (tpackMap(id) ? TPACK_HILL_SHADE : typeof HILL_SHADE !== 'undefined' ? HILL_SHADE : 1);
const mapExtra = (id, key, crag) => { if (!tpackMap(id)) return null; const m = MAPS[validMap(id)], T = packTune(id), v5 = typeof tpackV5For === 'function' && tpackV5For(id), p2 = v5 && tpackV5P2(id), p3 = p2 && tpackV5P3(id), p4 = p3 && tpackV5P4(id), hd = typeof mapHillDraw === 'function' ? mapHillDraw(id) : 2.5;
  if (m.fenGround) {
    // Fen ground (MAPS `fenGround`): keeps the fen's own painted olive grass, murky water, weedy shallows and full-width mud
    // causeways/roads while enabling V7 vegetation and V9 rocks in groundPainter. Leaving out v5*/v6*/v8*/tune avoids the null N0
    // crash in groundPixels without editing hashed painter functions.
    return { ...(key ? {} : { hs: TPACK_HILL_SHADE }), smooth: !!m.smoothGrass, fenGround: true, ...(!key && typeof tpackV9For === 'function' && tpackV9For(id) ? { v9: 1, ...(tpackV9P3(id) ? { v9p3: 1, ...(tpackV9P4(id) ? { v9p4: 1 } : {}) } : {}) } : {}), ...(typeof tpackV7For === 'function' && tpackV7For(id) ? { v7: 1, ...(tpackV7P2(id) ? { v7p2: 1, ...(tpackV7P3(id) ? { v7p3: 1 } : {}) } : {}) } : {}), pack: true };
  }
  // V6's bridge ends (the worn apron, the stone abutments, the supplied decal) suit Copper Bluffs' narrow bridge. A map with concrete
  // bridges (MAPS `bridge: 'concrete'`, wide decks with their own approach slabs: Twin Lakes) leaves them out, so its ground stays as it is.
  // On Lakeside leave grass below the raised rim, so gaps between crags show the plateau.
  const stoneEnds = m.bridge !== 'concrete' && m.bridgeEnds !== false;
  // Keep the grass cap and the market square in the keys for their own sheets.
  const surface = crag && m.grassRim ? { grassRim: 2 } : !crag && m.packedSquare ? { packedSquare: m.square } : {};
  return { ...(key ? surface : { hs: TPACK_HILL_SHADE }), pads: m.pads || m.streets || null, smooth: !!m.smoothGrass, pack: true, ...(v5 && !m.grassRim ? { v5: true } : {}), ...(p2 ? { v5p2: true, scree: key ? 'v5' : tpackScree() } : {}), ...(p3 ? { v5p3: true } : {}), ...(p4 ? { v5p4: true } : {}), ...(typeof tpackV6P2 === 'function' && tpackV6P2(id) ? { v6p2: true, ...(typeof TPACK_V6 !== 'undefined' && tpackV6Has('shore') ? { shore6: key ? 'shore6:' + TPACK_V6.shore.b64.length : tpackShore6() } : {}), ...(!stoneEnds ? {} : typeof TPACK_V6 !== 'undefined' && tpackV6Has('abutDecal') ? { abut6: TPACK_V6.abutDecal.length } : {}), ...(tpackV6P4(id) ? { v6p4: true } : {}) } : {}), ...(typeof tpackV6For === 'function' && tpackV6For(id) ? { v6: true, bridges: (stoneEnds && typeof G !== 'undefined' && G && G.bridges || []).map((b) => [Math.round(b.a.x), Math.round(b.a.y), Math.round(b.b.x), Math.round(b.b.y), Math.round(b.w)]) } : {}), ...(hd !== 2.5 ? { hillDraw: hd } : {}), ...(!crag && typeof tpackV11P3 === 'function' && tpackV11P3(id) ? { v11p3: 1 } : {}), ...(!crag && typeof tpackV11BridgeFor === 'function' && tpackV11BridgeFor(id) ? { v11bridge: 1 } : {}), ...(!key && typeof tpackV9For === 'function' && tpackV9For(id) ? { v9: 1, ...(tpackV9P3(id) ? { v9p3: 1, ...(tpackV9P4(id) ? { v9p4: 1 } : {}) } : {}) } : {}), ...(typeof tpackV8For === 'function' && tpackV8For(id) ? { v8: 1, ...(tpackV8P3(id) ? { v8p3: 1 } : {}) } : {}), ...(typeof tpackV7For === 'function' && tpackV7For(id) ? { v7: 1, ...(tpackV7P2(id) ? { v7p2: 1, ...(tpackV7P3(id) ? { v7p3: 1 } : {}) } : {}) } : {}), ...(T.on ? { tune: { trackHalf: T.trackHalf, ruts: T.ruts, offTrack: T.offTrack, bank0: T.bank0, bankPatchy: T.bankPatchy, cliffFoot: T.cliffFoot, roadPale: T.roadPale, shoreGravel: T.shoreGravel, cliffSolid: T.cliffSolid } } : {}) }; };
// Builds a map's ground painter. For MAPS `fenGround`, passes two plain extra objects: pack:false to groundPixels (and ground
// workers) so dirt-cell mud roads, ramps, causeways and village lanes stay full width, and pack:true to groundPainter for V7/V9.
function makeMapPainter(terr, seed, roads, bridges, cliffs, fords, theme, bridgeKind, hgt, mesas, id, plain) {
  const extra = plain ? null : mapExtra(id);   // (plain: the start menu's hidden world, without the terrain pack)
  if (!extra || !extra.fenGround) return groundPainter(terr, seed, roads, bridges, cliffs, fords, theme, bridgeKind, hgt, mesas, extra);
  const pxExtra = Object.assign({}, extra, { pack: false });
  const px = groundPixels(terr, seed, roads, cliffs, fords, theme, hgt, mesas, pxExtra);
  const sc = groundPainter(terr, seed, roads, bridges, cliffs, fords, theme, bridgeKind, hgt, mesas, extra);
  return {
    paint(g, X0, Y0, w, h, ox = 0, oy = 0, K = 1) {
      const img = g.createImageData(w * K, h * K);
      px.pixels(img.data, X0, Y0, w, h, K);
      g.putImageData(img, ox * K, oy * K);
      sc.decorate(g, X0, Y0, w, h, ox, oy, K);
    },
    decorate: sc.decorate, rocks: sc.rocks, trees: sc.trees, low: sc.low, stamps: sc.stamps,
    args: [terr, seed, roads, cliffs, fords, theme, hgt, mesas, pxExtra],
  };
}
// V7 low growth, painted into the ground in world pixels (seen from the camera, a round thing on the ground is a 2:1
// ellipse, as a low shrub or tuft seen from 30 degrees up). The light is from the upper left (in the world: from -x, -y
// turned by the view, near enough up the screen); each piece's look from its own draw q, so every tile paints it the same.
function lowGrowth7(g, s) {
  const { x, y, r, a, q } = s, fen = typeof TPACK_FEN !== 'undefined' && TPACK_FEN;
  if (s.low === 'floor') {   // the forest floor: a soft dark, slightly olive pool
    const gr = g.createRadialGradient(x, y, 0, x, y, r * 1.25), c0 = fen ? '16,20,10' : '0,52,0', c1 = fen ? '18,22,12' : '0,56,0';
    gr.addColorStop(0, `rgba(${c0},${(fen ? 0.42 : 0.55) * a})`); gr.addColorStop(0.6, `rgba(${c0},${(fen ? 0.3 : 0.42) * a})`); gr.addColorStop(1, `rgba(${c1},0)`);   // (the deep green: gl.js keeps its shade, V7)
    g.fillStyle = gr; g.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6); return;
  }
  if (s.low === 'shadow') {   // contact shadow at a tree's foot (its own painted shadow falls further off, down and right)
    const gr = g.createRadialGradient(x + 0.6, y + 0.6, 0, x + 0.6, y + 0.6, r), c0 = fen ? '12,15,8' : '0,40,0', c1 = fen ? '14,17,9' : '0,44,0';
    gr.addColorStop(0, `rgba(${c0},0.6)`); gr.addColorStop(0.55, `rgba(${c1},0.34)`); gr.addColorStop(1, `rgba(${c1},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2 + 2, r * 2 + 2); return;
  }
  if (s.low === 'shadow3') {   // (Phase 3) contact shadow in two parts: a tight dark core at the trunk, a soft wider pool under the crown
    const gr = g.createRadialGradient(x + 0.4, y + 0.3, 0, x + 0.4, y + 0.3, r * 1.25), c0 = fen ? '14,17,9' : '0,44,0', c1 = fen ? '16,19,10' : '0,46,0';
    gr.addColorStop(0, `rgba(${c0},0.42)`); gr.addColorStop(0.6, `rgba(${c1},0.26)`); gr.addColorStop(1, `rgba(${c1},0)`);
    g.fillStyle = gr; g.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6 + 2, r * 2.6 + 2);
    const c2 = g.createRadialGradient(x, y, 0, x, y, 2.6), c2a = fen ? '10,12,6' : '0,30,0', c2b = fen ? '12,14,8' : '0,34,0';
    c2.addColorStop(0, `rgba(${c2a},0.75)`); c2.addColorStop(1, `rgba(${c2b},0)`);
    g.fillStyle = c2; g.fillRect(x - 3, y - 3, 6, 6); return;
  }
  if (s.low === 'bush') {   // a shrub: a shadow, then a few overlapping leafy clumps, dark below, lit on top left
    const h = (k) => { const v = Math.sin((q * 9301 + k * 49297) % 233280) * 43758.5453; return v - Math.floor(v); };
    g.fillStyle = 'rgba(0,34,0,0.45)'; g.beginPath(); g.arc(x + r * 0.5, y + r * 0.5, r * 1.15, 0, 7); g.fill();
    const tone = h(1), base = [26 + tone * 10, 54 + tone * 16, 10 + tone * 6];   // (green over red near 2: gl.js keeps a shrub's shade, V7)
    for (let k = 0, n = 3 + Math.floor(h(2) * 3); k < n; k++) {
      const a2 = h(k + 3) * 6.283, d = r * 0.5 * h(k + 9), px = x + Math.cos(a2) * d, py = y + Math.sin(a2) * d, rr = r * (0.55 + h(k + 15) * 0.35);
      g.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`; g.beginPath(); g.arc(px, py, rr, 0, 7); g.fill();
      g.fillStyle = `rgba(${(base[0] + 36) | 0},${(base[1] + 80) | 0},${(base[2] + 14) | 0},0.9)`; g.beginPath(); g.arc(px - rr * 0.3, py - rr * 0.3, rr * 0.55, 0, 7); g.fill();
    }
    return;
  }
  // a tuft: a few short strokes of darker and lighter grass
  const h = (k) => { const v = Math.sin((q * 7919 + k * 104729) % 233280) * 43758.5453; return v - Math.floor(v); };
  g.lineWidth = 0.9; g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const a2 = -2.36 + (h(k) - 0.5) * 1.4, l = r * (0.6 + h(k + 7) * 0.6), bx = x + (h(k + 11) - 0.5) * r, by = y + (h(k + 13) - 0.5) * r;
    g.strokeStyle = k % 2 ? 'rgba(70,128,22,0.8)' : 'rgba(14,52,6,0.75)';
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a2) * l, by + Math.sin(a2) * l); g.stroke();
  }
}
function groundPainter(terr, seed, roads, bridges, cliffs, fords, theme, bridgeKind, hgt, mesas, extra) {
  const snow = theme === 'snow', px = groundPixels(terr, seed, roads, cliffs, fords, theme, hgt, mesas, extra);
  const pack = !!(extra && extra.pack);
  let P = null, P_rocks = [];   // scenery stamps and bridge pictures; the rock piles standing in the list
  // (the tune's tree groups: a smooth noise over the cells, about 3.5 cells across, the same every battle of the map)
  const sizeNoise = (cx, cy) => {
    const h = (i, j) => { let v = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed | 0, 1442695041); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
    const fx = cx / 3.5, fy = cy / 3.5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, s = (t) => t * t * (3 - 2 * t);
    return (h(i, j) * (1 - s(a)) + h(i + 1, j) * s(a)) * (1 - s(b)) + (h(i, j + 1) * (1 - s(a)) + h(i + 1, j + 1) * s(a)) * s(b);
  };
  function prepare() {
    buildScenery();
    // (the pack: a sprite for every tree in its tables. Not with V7 (Copper Bluffs), whose woods take their own sprites: this private
    // build never swaps the painted trees into the shared voxel ones, so other maps keep theirs)
    if (pack && !(extra && extra.v7) && typeof tpackScenery === 'function') tpackScenery();
    if (pack && typeof treePicFetch === 'function') treePicFetch();
    // Scenery stamps, back to front, each with the box it covers (shadow included).
    const rs = rng(seed ^ 0x2c1b3c6d), stamps = [], trees = [], rocks = [];
    const upright = pack && !snow && typeof ROCK_PICS !== 'undefined';   // (this private build: the terrain pack's maps only)   // (rock piles stand in the list: models.js ROCK_PICS)
    const rock = (x, y, sc) => { if (upright) rocks.push({ kind: 'rockpic', v: Math.floor(rs() * 8), sc, x, y }); else sprite(scenery.rocks[Math.floor(rs() * scenery.rocks.length)], x, y); };
    const sprite = (s, x, y) => {
      const x0 = Math.min(Math.round(x + s.ox), Math.round(x + s.sox)), y0 = Math.min(Math.round(y + s.oy), Math.round(y + s.soy));
      const x1 = Math.max(Math.round(x + s.ox) + s.img.width, Math.round(x + s.sox) + s.sh.width), y1 = Math.max(Math.round(y + s.oy) + s.img.height, Math.round(y + s.soy) + s.sh.height);
      stamps.push({ s, x, y, x0, y0, x1, y1 });
    };
    // V7 Phase 1 (Copper Bluffs, tpack.js tpackV7For): the woods as clusters. The cells that block are the same; within them a
    // slow cluster field decides how dense each is and how big its trees: tight groups of big trees (pines in the middle,
    // leafy trees toward the edge) with smaller ones and saplings round them, thin single small trees with undergrowth where
    // the field is low, so a long belt reads as groups. Trees lean toward the wood's inside, leaving a ragged edge of grass
    // inside the edge cells. Low growth (the forest floor, contact shadows, shrubs, tufts) is painted into the ground.
    const V7 = !!(pack && !snow && extra && extra.v7 && typeof tpackV7Kinds === 'function'), r7 = rng(seed ^ 0x7e9a11c3);
    if (typeof V11_TONE !== 'undefined') V11_TONE = !!(extra && extra.v11p3);   // (V11 Phase 3: the trees' tone for this map)
    const W7 = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && terr[y * MAP + x] === 2;
    // (V7 Phase 2, tpack.js tpackV7P2: the supplied pieces. Trees and saplings take them where their kind is on; shrubs and
    // tufts go to the undergrowth list (lowVegDraw: drawn over the ground under every unit, in their own colours) instead of
    // being painted into the ground. Every draw of r7 is taken whichever kinds are on, so nothing moves between tests.)
    const V7A = V7 && !!extra.v7p2, lowList = [];
    // (V7 Phase 3, tpack.js tpackV7P3: the woods' make-up. Species in zones of a slow field each, cut at the woods cells'
    // own quantiles so about 65% V2 pines, 20% spruces, 15% broadleaf; compact groups with room between crowns; small
    // trees and saplings on the edges; a two-part contact shadow; conifers a deeper green (tpack.js); undergrowth on the
    // woods' edges and by the rock outcrops, none scattered over open grass, thin inside the woods)
    const V7C = V7A && !!extra.v7p3;
    let keep7 = null, zoneB = 2, zoneS = 2;
    if (V7C) {
      const fb = [], fs = [];
      for (let c = 0; c < MAP * MAP; c++) if (terr[c] === 2) { const x = c % MAP, y = Math.floor(c / MAP); fb.push(sizeNoise(x * 0.75 + 87, y * 0.75 + 19)); fs.push(sizeNoise(x * 0.7 + 41, y * 0.7 + 3)); }
      fb.sort((a, b) => a - b); fs.sort((a, b) => a - b);
      zoneB = fb[Math.floor(fb.length * (1 - TPACK_V7_MIX.broadleaf))] || 2; zoneS = fs[Math.floor(fs.length * (1 - TPACK_V7_MIX.spruce / (1 - TPACK_V7_MIX.broadleaf)))] || 2;
      tpackV7Deep(true);
    }
    const lowA = (kind, x, y, sc, u) => { if (!V7A) return; const wd = terr[Math.floor(y / CELL) * MAP + Math.floor(x / CELL)] === 2; if ((u * 9973) % 1 > (keep7 !== null ? keep7 : kind === 'bush' ? (wd ? 0.3 : 0.75) : (wd ? 0.6 : 0.25))) return;   // (thinned: shrubs mostly on the woods' edges, few hidden inside; about 8,400 pieces in all)
      const L = tpackV7Kind(kind); if (L.length && tpackV7Cat(kind)) lowList.push({ kind, i: L[Math.floor(u * L.length) % L.length], sc: Math.round(sc * 20) / 20, x, y }); };
    const low7 = (kind, x, y, r, a) => (V7A && (kind === 'bush' || kind === 'tuft')) ? lowA(kind === 'tuft' ? 'grass' : 'bush', x, y, kind === 'tuft' ? 0.7 + (r - 2.2) * 0.17 : 0.7 + (r - 2.6) * 0.12, r7()) : stamps.push({ low: kind, x, y, r, a: a == null ? 1 : a, q: r7(), x0: x - r * 1.6 - 2, y0: y - r * 1.6 - 2, x1: x + r * 1.6 + 3, y1: y + r * 1.6 + 3 });
    // (no undergrowth on the concrete pads, the tracks or by a bridge: a cell within 1.2 cells of a track's line or a bridge end)
    const bare7 = new Uint8Array(V7 ? MAP * MAP : 0);
    if (V7) {
      for (const [px, py, pw, ph] of (extra.pads || [])) for (let y = py - 1; y <= py + ph; y++) for (let x = px - 1; x <= px + pw; x++) if (x >= 0 && y >= 0 && x < MAP && y < MAP) bare7[y * MAP + x] = 1;
      const near = (x, y, r) => { for (let yy = Math.floor((y - r) / CELL); yy <= Math.floor((y + r) / CELL); yy++) for (let xx = Math.floor((x - r) / CELL); xx <= Math.floor((x + r) / CELL); xx++) if (xx >= 0 && yy >= 0 && xx < MAP && yy < MAP) bare7[yy * MAP + xx] = 1; };
      for (const road of roads || []) for (let i = 1; i < road.length; i++) { const a = road[i - 1], b = road[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6) || 1; for (let k = 0; k <= n; k++) near(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, CELL * 0.9); }
      for (const b of bridges || []) { near(b.a.x, b.a.y, CELL * 2); near(b.b.x, b.b.y, CELL * 2); }
      if (extra.v7p2 && cliffs) for (let c = 0; c < MAP * MAP; c++) if (cliffs[c]) near((c % MAP + 0.5) * CELL, (Math.floor(c / MAP) + 0.5) * CELL, CELL * 2);   // (Phase 2: none by the crags, where the raised ground can hide the ground behind)
    }
    // V9 Phase 2 (tpack.js tpackV9For: the V9 rocks, Copper Bluffs). Upright boulders only on rocky cells (they block): a
    // formation over two rocky cells side by side on the screen, else a large boulder (smaller on a lone cell, so it stays on
    // it), a medium one beside it now and then, mossy ones near woods; small flat stone clusters on the walkable cells next
    // to them and in place of the old piles on open ground, drawn with the undergrowth (under every unit); a soft contact
    // shade under each upright rock there too (their own cast shadows are in the pictures). A kind left out keeps the old
    // pile. Draws of its own (r9); rs's kept.
    const V9 = !!(pack && upright && !snow && extra && extra.v9 && typeof tpackV9Kind === 'function'), r9 = rng(seed ^ 0x9e0c4b1), used9 = new Uint8Array(V9 ? MAP * MAP : 0);
    const V9C = V9 && !!extra.v9p3;   // (V9 Phase 3: kept pieces only, rings of flat stones, small cliff-foot boulders flat)
    if (V9) { V9_DISP = true; V9_P3 = V9C; V9_P4 = V9C && !!extra.v9p4; tpackV9Load(); }   // (V9 Phase 4: the replacement pieces)
    const R9 = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && terr[y * MAP + x] === 3 && !(cliffs && cliffs[y * MAP + x]);
    const woodsNear9 = (cx, cy) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = cx + i, y = cy + j; if (x >= 0 && y >= 0 && x < MAP && y < MAP && terr[y * MAP + x] === 2) return true; } return false; };
    const pick9 = (cat) => { const L = V9C ? tpackV9Pool(cat) : tpackV9Kind(cat); return L[Math.floor(r9() * L.length) % L.length]; };
    const W9 = { L: 44, M: 27, F: 75, ML: 44, MM: 27 };   // (view px across at size 1, for the contact shade)
    const up9 = (cat, x, y, sc) => {
      let v = pick9(V9C && cat === 'L' ? 'BIG' : cat), wc = W9[cat];
      if (Array.isArray(v)) { const [i, m] = v; v = i; sc *= m; wc = m === 1 ? W9.L : W9.M; }
      if (v === 1003) sc *= 0.92;   // (R07, the rounded one, a little smaller: it reads bulkier)   // (Phase 3: a large boulder may be a solid medium drawn larger)
      const q = tpackV9Q(sc); rocks.push({ kind: 'rockpic', v9: true, v, sc: q, x, y }); lowList.push({ kind: 'shade', x, y, w: wc * q * 0.8, c: V9C });
    };
    const ring9 = (cx, cy, n, d0, d1) => {   // (Phase 3: small flat stones round a rock, on open cells, at uneven angles and distances)
      for (let k = 0; k < n; k++) {
        const a = r9() * 6.283, d = (d0 + r9() * (d1 - d0)) * CELL, x = (cx + 0.5) * CELL + Math.cos(a) * d, y = (cy + 0.5) * CELL + Math.sin(a) * d, fs = r9();
        const X = Math.floor(x / CELL), Y = Math.floor(y / CELL);
        if (X < 0 || Y < 0 || X >= MAP || Y >= MAP || terr[Y * MAP + X] !== 0 || (bare7.length && bare7[Y * MAP + X])) continue;
        flat9(x, y, 0.5 + fs * 0.4);
      }
    };
    const flat9 = (x, y, sc) => { if (tpackV9Cat('S')) lowList.push({ kind: 'stone', i: pick9('S'), sc: tpackV9Q(sc), x, y }); else r9(); };
    function cluster9(cx, cy, x0, y0) {
      const c = cy * MAP + cx, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => R9(cx + i, cy + j)).length, moss = woodsNear9(cx, cy) && r9() < 0.6;
      const u = r9(), right = V9C ? R9(cx - 1, cy + 1) && !used9[(cy + 1) * MAP + cx - 1] : R9(cx + 1, cy - 1) && !used9[(cy - 1) * MAP + cx + 1];   // (Phase 3: its partner to the left on the screen, a row on, not laid out yet; Phase 2 looked a row back, already laid out, so it never placed one)
      if (!used9[c] && right && u < 0.95 && tpackV9Cat('F')) {   // a formation over this cell and the one to its right on the screen
        if (V9C) { used9[c] = used9[(cy + 1) * MAP + cx - 1] = 1; up9('F', cx * CELL + 1 + r9() * 1.5, (cy + 1) * CELL - 2 - r9() * 1.5, 0.9 + r9() * 0.1); }   // (its foot just inside this cell, at the corner it shares with its partner: never on an open cell)
        else { used9[c] = used9[(cy - 1) * MAP + cx + 1] = 1; up9('F', (cx + 1) * CELL + (r9() - 0.5) * 3, cy * CELL + 6 + (r9() - 0.5) * 3, 0.9 + r9() * 0.1); }
      } else if (!used9[c]) {
        used9[c] = 1;
        const big = moss && tpackV9Cat('ML') ? 'ML' : tpackV9Cat('L') ? 'L' : null;
        if (big) up9(big, x0 + 12 + (r9() - 0.5) * 3, y0 + 15 + (r9() - 0.5) * 3, (nb ? 0.92 : 0.76) + r9() * 0.08);
        else { r9(); r9(); r9(); rocks.push({ kind: 'rockpic', v: Math.floor(r9() * 8), sc: 0.8 + r9() * 0.25, x: x0 + 12, y: y0 + 13 }); }
      }
      if (r9() < 0.45) { const med = moss && tpackV9Cat('MM') ? 'MM' : tpackV9Cat('M') ? 'M' : null; const mx = x0 + 12 + (r9() - 0.5) * 10, my = y0 + 17 + r9() * 4; if (med) up9(med, mx, my, 0.55 + r9() * 0.2); else r9(); }
      if (V9C) { ring9(cx, cy, 2 + Math.floor(r9() * 3), 0.6, 1.15); return; }
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {   // small flat stones on the open cells next to it
        const x = cx + i, y = cy + j, k = r9(), fx = r9(), fy = r9(), fs = r9();
        if (x < 0 || y < 0 || x >= MAP || y >= MAP || terr[y * MAP + x] !== 0 || (bare7.length && bare7[y * MAP + x]) || k > 0.38) continue;
        flat9((x + 0.5 - i * 0.25) * CELL + (fx - 0.5) * 10, (y + 0.5 - j * 0.25) * CELL + (fy - 0.5) * 10, 0.7 + fs * 0.35);
      }
    }
    function woods7(cx, cy, x0, y0) {
      const K7 = tpackV7Kinds(), cl = sizeNoise(cx * 1.45 + 13, cy * 1.45 + 29), fine = sizeNoise(cx * 3.1 + 5, cy * 3.1 + 71);
      let ix = 0, iy = 0, nb = 0;   // toward the wood's inside
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (W7(cx + ox, cy + oy)) { ix += ox; iy += oy; nb++; }
      const edge = nb < 8, il = Math.hypot(ix, iy) || 1;
      const core = cl > 0.56, gap = cl < 0.4 && fine < 0.6;
      let n = core ? (nb >= 7 ? 2 + (r7() < 0.3 ? 1 : 0) : 1 + (r7() < 0.7 ? 1 : 0)) : gap ? 1 : 1 + (r7() < 0.22 ? 1 : 0);
      if (V7C) n = Math.min(n, core && nb >= 7 ? 2 : edge ? 2 : 1 + (fine > 0.62 ? 1 : 0));   // (Phase 3: compact groups, room between the crowns)
      const zone = V7C ? (sizeNoise(cx * 0.75 + 87, cy * 0.75 + 19) >= zoneB ? 'b' : sizeNoise(cx * 0.7 + 41, cy * 0.7 + 3) >= zoneS ? 's' : 'p') : null;   // (about 1.35 a cell, from 1.13: within the far view's block budget)
      let pu = 0; const pick = (arr) => arr[Math.floor((pu = r7()) * arr.length)];
      const spruce = sizeNoise(cx * 0.8 + 41, cy * 0.8 + 3) > 0.6;   // (about a quarter of the conifers: the V2 pines' dark green leads, as in the target)   // (V7 Phase 2: conifers in stands of one kind, pine or spruce)
      const spots = [];
      for (let i = 0; i < n; i++) {
        // the kind and size: the first tree of a cell by the field (big in the cores), the others smaller; saplings at the edges
        const lu = r7(), leafy = V7C ? (zone === 'b' ? lu > 0.12 : lu < 0.03) : lu < (edge ? 0.5 : 0.28) + (fine - 0.5) * 0.3;   // (Phase 3: by zone, a stray now and then)
        let size = i === 0 ? (core ? (nb >= 7 ? 'big' : r7() < 0.5 ? 'big' : 'mid') : gap ? 'small' : r7() < 0.55 ? 'mid' : 'small') : r7() < (edge ? 0.55 : 0.3) ? 'sap' : 'small';
        if (V7C && edge) size = i === 0 ? (size === 'big' ? 'mid' : size) : 'sap';   // (Phase 3: the edges small: no big trees, the others saplings)
        const [j, sc] = size === 'sap' ? pick(K7.sapling[leafy ? 'broadleaf' : 'pine']) : pick(K7[leafy ? 'broadleaf' : 'pine'][size]);
        const sc2 = sc * (0.93 + r7() * 0.14);   // (no two quite alike; uniform scale only)
        // where: spread in the cell, drawn toward the inside on an edge cell; not on top of the cell's other trees
        let x, y, tries = 0;
        do {
          x = x0 + 3 + r7() * 18 + (edge ? ix / il * 4.5 : 0); y = y0 + 4 + r7() * 16 + (edge ? iy / il * 4.5 : 0); tries++;
        } while (tries < 6 && spots.some((q) => Math.hypot(q[0] - x, (q[1] - y) * 1.4) < (size === 'sap' ? 6 : V7C ? 11 : 9)));
        x = Math.max(x0 + 1, Math.min(x0 + CELL - 1, x)); y = Math.max(y0 + 2, Math.min(y0 + CELL - 1, y));
        spots.push([x, y]);
        let s = tpackV7Sprite(j, Math.round(sc2 * 100) / 100, (leafy ? scenery.trees : scenery.pines)[0]);
        if (V7A) {   // the supplied piece of its kind, at its size class (uniform scale; the art is drawn at the size of a middle tree)
          const kind = size === 'sap' ? 'sapling' : leafy ? 'broadleaf' : (V7C ? zone === 's' : spruce) ? 'spruce' : 'pine';
          let L = tpackV7Kind(kind); if (kind === 'sapling') L = leafy ? L.slice(2) : L.slice(0, 2);   // (saplings 1-2 are conifers, 3-6 leafy)
          if (L.length && tpackV7Cat(kind)) s = tpackV7ArtSprite(L[Math.floor(pu * L.length) % L.length], Math.round({ big: 1.12, mid: 1, small: 0.86, sap: 0.9 }[size] * (sc2 / sc) * 50) / 50, s);
        }
        trees.push({ s, burnt: (leafy ? scenery.burntTrees : scenery.burntPines)[j % 5], pine: !leafy, x, y, v7: size });
        low7(V7C ? 'shadow3' : 'shadow', x, y, size === 'big' ? 7 : size === 'mid' ? 6 : size === 'small' ? 5 : 3.5, 1);   // contact shadow
      }
      low7('floor', x0 + 12, y0 + 12, 13 + r7() * 3, core ? 1 : 0.7);   // the forest floor: darker, damper ground under the trees
      keep7 = V7C ? (edge ? 0.38 : 0.06) : null;
      for (let k = 0, m = (gap ? 3 : 1) + Math.floor(r7() * 2); k < m; k++) low7('bush', x0 + 3 + r7() * 18, y0 + 3 + r7() * 18, 3.2 + r7() * (gap ? 2.8 : 1.8));
      keep7 = V7C ? (edge ? 0.55 : 0.1) : null;
      if (V7A) for (let k = 0, m = 1 + Math.floor(r7() * 2); k < m; k++) { const u = r7(); lowA('grass', x0 + 3 + r7() * 18, y0 + 3 + r7() * 18, 0.65 + r7() * 0.3, u); }   // (tufts in the forest floor)
      keep7 = null;
      if (edge && r7() < 0.07 && typeof ROCK_PICS !== 'undefined') {   // (a few rocks in with the trees; V9: a mossy or plain medium boulder, the woods cell blocks)
        const v = Math.floor(r7() * 8), sc = 0.22 + r7() * 0.18, x = x0 + 12 + ix / il * 3 + (r7() - 0.5) * 8, y = y0 + 13 + iy / il * 3 + (r7() - 0.5) * 8, flip = r7() < 0.5;
        const med = V9 ? (tpackV9Cat('MM') ? 'MM' : tpackV9Cat('M') ? 'M' : null) : null;
        if (med) { up9(med, x, y, 0.38 + (sc - 0.22) * 0.8); if (V9C) ring9(cx - Math.sign(ix), cy - Math.sign(iy), 1 + Math.floor(r9() * 2), 0, 0.45); } else rocks.push({ kind: 'rockpic', v, sc, x, y, flip });   // (about the old stones' size: no clutter; Phase 3: a stone or two in the grass outside)
      }
    }
    for (let cy = 0; cy < MAP; cy++) {
      for (let cx = 0; cx < MAP; cx++) {
        const t = terr[cy * MAP + cx], x0 = cx * CELL, y0 = cy * CELL;
        if (V7 && t === 0 && !bare7[cy * MAP + cx]) {   // (V7: undergrowth on the grass by a wood and a little elsewhere: shrubs and tufts, in the ground, never blocking)
          let nw = 0; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (W7(cx + ox, cy + oy)) nw++;
          let nr = 0; if (V7C) for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const xx = cx + ox, yy = cy + oy; if (xx >= 0 && yy >= 0 && xx < MAP && yy < MAP && terr[yy * MAP + xx] === 3 && !(cliffs && cliffs[yy * MAP + xx])) nr++; }   // (Phase 3: by a rock outcrop)
          keep7 = V7C ? (nw ? 0.6 : nr ? 0.5 : 0) : null;
          if ((nw || nr) && r7() < 0.55) for (let k = 0, m = 1 + Math.floor(r7() * 2); k < m; k++) low7('bush', x0 + 2 + r7() * 20, y0 + 2 + r7() * 20, 2.6 + r7() * 2.2);
          keep7 = V7C ? (nw ? 0.22 : nr ? 0.35 : 0) : null;
          if (r7() < (nw || nr ? 0.7 : 0.09)) for (let k = 0, m = 2 + Math.floor(r7() * 4); k < m; k++) low7('tuft', x0 + r7() * 24, y0 + r7() * 24, 2.2 + r7() * 1.8);
          keep7 = null;
        }
        if (t === 2) {
          const n = 1 + (rs() < (pack ? 0.125 : 0.5) ? 1 : 0);   // (the pack, V2: about a quarter fewer trees in the woods; every woods cell keeps one, and the cells themselves block as before)
          for (let i = 0; i < n; i++) {
            const pine = rs() < (pack ? 0.7 : 0.4);   // (the pack: mostly conifers, as in the target picture; V3: 70%)
            const set = snow ? scenery.snowPines : pine ? scenery.pines : scenery.trees;   // winter woods are all snowy pines
            let v = Math.floor(rs() * set.length);
            // (the tune: trees sized by a slow noise, so big ones stand in groups with smaller ones between them, smaller still
            // inside a wood and the second tree in a cell always small; the same draw of rs, so the rest stays put)
            if (pack && !snow && TERRAIN_TUNE.sizeGroups && typeof tpackTreeClass === 'function') {
              const inner = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([ox, oy]) => terr[(cy + oy) * MAP + cx + ox] === 2);
              let want = sizeNoise(cx, cy) > 0.6 ? 2 : sizeNoise(cx, cy) < 0.42 ? 0 : 1;
              if (inner) want = Math.max(0, want - 1);
              if (i === 1) want = 0;
              const cand = []; for (let j = 0; j < set.length; j++) if (tpackTreeClass(pine, j) === Math.min(want, pine ? 2 : 1)) cand.push(j);
              if (cand.length) v = cand[v % cand.length];
            }
            // Trees are not painted into the ground: they sway in the wind and can burn (treesInView, drawTree).
            const tx = x0 + 4 + rs() * 16, ty = y0 + 6 + rs() * 14;
            if (!V7) trees.push({ s: set[v], burnt: (snow || pine ? scenery.burntPines : scenery.burntTrees)[v % 5], pine: snow || pine, x: tx, y: ty });
          }
          if (V7) woods7(cx, cy, x0, y0);   // (V7: the cell's trees laid out again, from a draw of their own; rs's draws above kept, so the rest of the map stays put)
        } else if (t === 5 && fords && fords[cy * MAP + cx]) {
          if (!pack) { if (rs() < 0.3) sprite(scenery.rocks[Math.floor(rs() * scenery.rocks.length)], x0 + 4 + rs() * 16, y0 + 4 + rs() * 16); }   // a few boulders in the ford (other maps, as before)
          else if (rs() < 0.3) { rs(); rs(); rs(); }   // (no boulders standing in the water: owner, 2026-11-28, "remove rocks from the water, those looked bad"; the draws kept so the rest of the map's scenery stays put)
        } else if (t === 3 && cliffs && cliffs[cy * MAP + cx]) {
          // painted with the ground (paintCliffs)
        } else if (t === 3) {
          if (V9) { rs(); rs(); rs(); rs(); cluster9(cx, cy, x0, y0); }   // (V9: the old pile's draws taken, so nothing else moves)
          else if (!pack) sprite(scenery.rocks[Math.floor(rs() * scenery.rocks.length)], x0 + 12 + (rs() - 0.5) * 4, y0 + 13 + (rs() - 0.5) * 4);   // (other maps: as before)
          else rock(x0 + 12 + (rs() - 0.5) * 4, y0 + 13 + (rs() - 0.5) * 4, 0.8 + rs() * 0.25);
        } else if (t === 0 && rs() < 0.28 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => terr[(cy + oy) * MAP + cx + ox] === 4)) {
          if (V9 && tpackV9Cat('S')) { const x = x0 + rs() * CELL, y = y0 + rs() * CELL, sc = 0.32 + rs() * 0.15; rs(); flat9(x, y, 0.75 + (sc - 0.32) * 2); }   // (V9: a small flat cluster under the units, not an upright pile on open ground)
          else if (!pack) sprite(scenery.rocks[Math.floor(rs() * scenery.rocks.length)], x0 + rs() * CELL, y0 + rs() * CELL);   // (other maps: as before)
          else rock(x0 + rs() * CELL, y0 + rs() * CELL, 0.32 + rs() * 0.15);
        } else if (t === 0 && rs() < 0.035) {
          const x = Math.round(x0 + rs() * CELL), y = Math.round(y0 + rs() * CELL);
          stamps.push({ bush: true, x, y, x0: x - 2, y0: y - 3, x1: x + 6, y1: y + 3 });
        }
      }
    }
    // (the tune: rock piles along the riverbanks and the cliffs' feet, from a draw of their own so nothing else moves: big and
    // small, turned either way, with small stones between; on the water's edge or the crag's foot, never in open ground)
    if (pack && upright && !snow && (TERRAIN_TUNE.shoreRocks || TERRAIN_TUNE.cliffRocks)) {
      const B5 = !!(extra && extra.v5p2);   // (V5 Phase 2: the V5 boulders at the cliffs' feet and rims, tpack.js tpackBoulder)
      let b5 = false;
      const r6 = rng(seed ^ 0x6a6e7f12);
      let put;
      const r2 = rng(seed ^ 0x5eed7a11); put = (x, y, sc) => rocks.push({ kind: 'rockpic', v: Math.floor(r2() * 8), sc, x, y, flip: r2() < 0.5, ...(b5 ? { b5: true } : {}) });
      const T4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], at = (x, y) => (x < 0 || y < 0 || x >= MAP || y >= MAP ? -1 : terr[y * MAP + x]);
      for (let cy = 1; cy < MAP - 1; cy++) for (let cx = 1; cx < MAP - 1; cx++) {
        const c = cy * MAP + cx, t = terr[c];
        if (TERRAIN_TUNE.shoreRocks && t === 4 && !(fords && fords[c])) {   // a water cell on the bank: rocks at its land side
          const land = T4.filter(([ox, oy]) => { const a = at(cx + ox, cy + oy); return a >= 0 && a <= 1; });
          const G2 = TERRAIN_TUNE.shoreGravel;   // (structural pass: a pile on most bank cells, none oversized, and more small stones)
          const V6r = !!(extra && extra.v6);
          if (V6r && land.length) {   // (V6: no grey piles: the V5 sandstone boulders, here and there along the bank, varied, from a draw of their own; the ground carries the rest)
            const pk = r6(), [ox, oy] = land[Math.floor(r6() * land.length)], rr = r6(), rx = r6(), ry = r6(), fl = r6() < 0.5;
            const P2b = !!(extra && extra.v6p2), clu6 = P2b ? sizeNoise(cx * 2.1 + 11, cy * 2.1 + 5) : 0.5;   // (Phase 2: in clusters, none elsewhere; sizes mixed wider)
            if ((P2b ? pk < (clu6 > 0.55 ? 0.6 : 0.06) : pk < 0.28) && !(bridges || []).some((b) => Math.hypot((cx + 0.5) * CELL - b.a.x, (cy + 0.5) * CELL - b.a.y) < b.w * 1.8 || Math.hypot((cx + 0.5) * CELL - b.b.x, (cy + 0.5) * CELL - b.b.y) < b.w * 1.8))
              rocks.push({ kind: 'rockpic', v: Math.floor(rr * 997) % 8, sc: P2b ? (rr < 0.2 ? 0.55 + rr * 0.7 : rr < 0.6 ? 0.3 + rr * 0.2 : 0.16 + (rr - 0.6) * 0.25) * (extra.v6p4 && rr < 0.6 ? 1.25 : 1) : rr < 0.25 ? 0.5 + rr * 0.6 : 0.24 + rr * 0.2, x: (cx + 0.5 + ox * 0.5) * CELL + (rx - 0.5) * (P2b ? 18 : 12), y: (cy + 0.5 + oy * 0.5) * CELL + (ry - 0.5) * (P2b ? 18 : 12), flip: fl, b5: true, ...(P2b && typeof tpackV6Has === 'function' && tpackV6Has('boulders') ? { b6: true } : {}) });
          }
          const put0 = put; if (V6r) put = () => { r2(); r2(); };   // (the grey piles' draws still taken, so the cliffs' rubble stays where it was)
          if (!land.length || r2() > (G2 ? 0.78 : 0.5)) { put = put0; continue; }
          const [ox, oy] = land[Math.floor(r2() * land.length)], ex = (cx + 0.5 + ox * 0.42) * CELL, ey = (cy + 0.5 + oy * 0.42) * CELL;
          const big = r2() < (G2 ? 0.18 : 0.3);
          put(ex + (r2() - 0.5) * 14 * Math.abs(oy || 0.4), ey + (r2() - 0.5) * 14 * Math.abs(ox || 0.4), big ? (G2 ? 0.48 + r2() * 0.17 : 0.55 + r2() * 0.35) : 0.26 + r2() * 0.18);
          for (let k = 0, n = (G2 ? 2 : 1) + Math.floor(r2() * 2.5); k < n; k++) put(ex + (r2() - 0.5) * 24, ey + (r2() - 0.5) * 24, G2 ? 0.1 + r2() * 0.12 : 0.16 + r2() * 0.12);   // stones between
          put = put0;
        } else if (TERRAIN_TUNE.cliffRocks && t === 3 && cliffs && cliffs[c] && hgt) {   // a cliff cell: piles at its foot, on the low side
          b5 = B5;
          const low = T4.filter(([ox, oy]) => { const a = at(cx + ox, cy + oy); return a >= 0 && a <= 1 && !(cliffs[(cy + oy) * MAP + cx + ox]) && hgt[(cy + oy) * MAP + cx + ox] < hgt[c] - 3; });
          const V5r = !!(extra && extra.v5), V5c = !!(extra && extra.v5p3);   // (V5: more, smaller boulders, none big enough to hide a unit)
          // (Phase 3: talus in clusters, not along every cliff: where a slow noise is high, bigger (1.25-1.5x) and close set;
          // elsewhere none. The same draws of r2, so nothing else moves)
          const clu = V5c ? sizeNoise(cx * 1.6 + 7, cy * 1.6 + 3) : 1, inC = clu > 0.56, big5 = V5c && inC ? 1.25 + 0.25 * Math.min(1, (clu - 0.56) / 0.25) : 1;
          if (low.length && r2() <= (V5r ? (V5c ? (inC ? 0.85 : 0) : 0.6) : 0.32)) {
            const [ox, oy] = low[Math.floor(r2() * low.length)], ex = (cx + 0.5 + ox * 0.55) * CELL, ey = (cy + 0.5 + oy * 0.55) * CELL;
            put(ex + (r2() - 0.5) * 12, ey + (r2() - 0.5) * 12, V5r ? (0.28 + r2() * 0.24) * big5 : 0.4 + r2() * 0.45);
            if (r2() < (V5r ? 0.85 : 0.6)) put(ex + (r2() - 0.5) * 20, ey + (r2() - 0.5) * 20, V5r ? 0.12 + r2() * 0.12 : 0.18 + r2() * 0.14);
          }
        }
        b5 = false;
        if (TERRAIN_TUNE.rimRocks && t === 3 && cliffs && cliffs[c] && hgt) {   // (structural pass: piles on the rim, on the high side; raised with the ground)
          b5 = B5;
          const high = T4.filter(([ox, oy]) => { const a = at(cx + ox, cy + oy); return a >= 0 && a <= 1 && !(cliffs[(cy + oy) * MAP + cx + ox]) && hgt[(cy + oy) * MAP + cx + ox] > hgt[c] + 3; });
          if (!high.length || r2() > 0.22) continue;
          const [ox, oy] = high[Math.floor(r2() * high.length)];
          put((cx + 0.5 + ox * 0.75) * CELL + (r2() - 0.5) * 10, (cy + 0.5 + oy * 0.75) * CELL + (r2() - 0.5) * 10, 0.3 + r2() * 0.35);
        }
      }
    }
    // (V6 Phase 2: the supplied stone abutments at each bridge end, when the V6 package has them)
    if (pack && extra && extra.v6p2 && typeof tpackV6ArtReady === 'function' && tpackV6ArtReady() && TPACK_V6.abut) (bridges || []).forEach((b, bi) => {
      for (const [ex, ey, dx, dy] of [[b.a.x, b.a.y, b.a.x - b.b.x, b.a.y - b.b.y], [b.b.x, b.b.y, b.b.x - b.a.x, b.b.y - b.a.y]]) { const l = Math.hypot(dx, dy) || 1; rocks.push({ kind: 'rockpic', v: bi * 2 + (dx > 0 ? 0 : 1), sc: b.w / 60, x: ex + dx / l * 6, y: ey + dy / l * 6, flip: dx < 0, ab6: true }); }
    });
    if (V7 && typeof treePicImg !== 'undefined' && !treePicImg) tpackV7Refill();
    if (V7A) tpackV7ArtLoad();
    if (V9C) for (let k = rocks.length - 1; k >= 0; k--) {   // (Phase 3: the small V5 boulders standing on open ground at the crags' feet and rims laid flat,
      // as small stone clusters under the units; the larger ones, part of the crag's foot, stay upright)
      const b = rocks[k]; if (!b.b5 || b.sc > 0.42) continue;
      const c = Math.floor(b.y / CELL) * MAP + Math.floor(b.x / CELL);
      if (terr[c] > 1) continue;
      rocks.splice(k, 1); flat9(b.x, b.y, 0.55 + b.sc);
    }
    if (lowList.length) lowList.sort((a, b) => a.y - b.y || a.x - b.x);   // (the strip not in yet: the V7 trees filled when it is)
    stamps.sort((a, b) => a.y - b.y);
    // V11 Phase 3 (tpack.js tpackV11P3; mapExtra v11p3): the static shade baked into the ground (P.shade, applied in decorate:
    // the strongest at each pixel, never piled up) and the bridge's own room (no rock drawn over its deck, rails or ends)
    const V11S = !!(extra && extra.v11p3), shade = [];
    if (V11S) {
      // (rocks by the bridges: a rock whose picture would reach over a deck is made smaller and moved to the far side of its
      // cell, or laid flat as stones if even that would; the cell, and so what blocks, is as it was)
      for (const b of bridges || []) {
        const dx = b.b.x - b.a.x, dy = b.b.y - b.a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hw = b.w / 2;
        const near = (x, y, sc) => { const u = (x - b.a.x) * ux + (y - b.a.y) * uy, v = (x - b.a.x) * -uy + (y - b.a.y) * ux; return u > -CELL * 1.3 && u < L + CELL * 1.3 && Math.abs(v) < hw + 10 + 38 * sc; };
        for (let k = rocks.length - 1; k >= 0; k--) {
          const r = rocks[k]; if (r.ab6 || !near(r.x, r.y, r.sc || 0.5)) continue;
          const v = (r.x - b.a.x) * -uy + (r.y - b.a.y) * ux, sgn = v >= 0 ? 1 : -1, cx = (Math.floor(r.x / CELL) + 0.5) * CELL, cy = (Math.floor(r.y / CELL) + 0.5) * CELL;
          const x2 = cx - uy * sgn * 9, y2 = cy + ux * sgn * 9, sc2 = Math.min(r.sc || 0.5, 0.42);
          if (!near(x2, y2, sc2)) { r.x = x2; r.y = y2; r.sc = sc2; continue; }
          rocks.splice(k, 1); if (typeof tpackV9Pool === 'function' && V9) lowList.push({ kind: 'stone', i: tpackV9Pool('S')[0], sc: 0.8, x: x2, y: y2 });
        }
      }
      const sz = { big: 1.2, mid: 1, small: 0.85, sap: 0.55 };
      for (const t of trees) { const k = sz[t.v7] || 0.9; shade.push([t.x + 8 * k, t.y + 2 * k, 13 * k, 6 * k, 0.58], [t.x + 0.5, t.y, 4.5 * k, 3.5 * k, 0.7]); }   // (a longer, softer cast shadow down and right of the tree's own, and its foot)
      for (const r of rocks) if (!r.ab6) { const k = (r.sc || 0.5) * (r.v9 ? 1.3 : 1); shade.push([r.x + 4 * k, r.y + 1.5 * k, 17 * k, 9 * k, 0.55]); }   // (a rock's ground)
      const T8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
      for (let cy = 1; cy < MAP - 1; cy++) for (let cx = 1; cx < MAP - 1; cx++) {
        const c = cy * MAP + cx, t = terr[c];
        if (t === 2) { let nb = 0; for (const [i, j] of T8) if (terr[(cy + j) * MAP + cx + i] === 2) nb++; if (nb >= 5) shade.push([(cx + 0.5) * CELL, (cy + 0.5) * CELL, 19, 19, Math.min(0.5, 0.28 + (nb - 5) * 0.07)]); }   // (the woods' interior)
        else if (t <= 1 && cliffs && hgt) { for (const [i, j] of T8) { const d = c + j * MAP + i; if (cliffs[d] && hgt[d] > hgt[c] + 3) { shade.push([(cx + 0.5 + i * 0.35) * CELL, (cy + 0.5 + j * 0.35) * CELL, 17, 17, 0.42]); break; } } }   // (a crag's foot, the low side)
      }
    }
    P_rocks = rocks;
    trees.sort((a, b) => a.y - b.y);
    // Bridges over the lakes (timber: stone abutments, plank deck, rails on posts; or concrete). Each is drawn once into its own
    // picture: drawn turned on every tile, its smoothed edges would differ a little from tile to tile.
    const bridgePics = (extra && extra.v11bridge ? [] : bridges || []).map((b) => {   // (V11 Phase 4A: none in the ground: the modular bridge is drawn over it, tpack.js)
      const dx = b.b.x - b.a.x, dy = b.b.y - b.a.y, L = Math.hypot(dx, dy), bw = b.w, ang = Math.atan2(dy, dx);
      const corners = [[-8, -bw / 2 - 5], [L + 8, -bw / 2 - 5], [-8, bw / 2 + 9], [L + 8, bw / 2 + 9]].map(([u, v]) => [b.a.x + u * Math.cos(ang) - v * Math.sin(ang), b.a.y + u * Math.sin(ang) + v * Math.cos(ang)]);
      const x0 = Math.floor(Math.min(...corners.map((c) => c[0]))) - 2, y0 = Math.floor(Math.min(...corners.map((c) => c[1]))) - 2;
      const x1 = Math.ceil(Math.max(...corners.map((c) => c[0]))) + 2, y1 = Math.ceil(Math.max(...corners.map((c) => c[1]))) + 2;
      const c = mkCanvas((x1 - x0) * GK, (y1 - y0) * GK), g = c.getContext('2d');   // (HD ground: at its pixels per world pixel)
      g.scale(GK, GK); g.translate(b.a.x - x0, b.a.y - y0); g.rotate(ang);
      bridgeGround(g, L, bw, bridgeKind === 'concrete');   // (the deck itself stands above the water: drawBridges)
      return { c, x: x0, y: y0 };
    });
    // (V6 Phase 3: the supplied stone abutments, flat on the ground at each straight bridge's ends: each drawn into a world-space
    // picture through the inverse of the view (toView), so it lies in the ground and is baked with it, under units and the deck)
    const abutPics = [];
    if (pack && extra && extra.abut6 && !extra.v11bridge && typeof TPACK_V6 !== 'undefined' && TPACK_V6.abutDecal) for (const b of bridges || []) {
      const dx = b.b.x - b.a.x, dy = b.b.y - b.a.y, L = Math.hypot(dx, dy) || 1;
      if (Math.abs(dy) > 0.5 && Math.abs(dx) > 0.5) continue;   // (straight bridges only, as the deck picture)
      for (const [end, D] of [[b.a, TPACK_V6.abutDecal[0]], [b.b, TPACK_V6.abutDecal[1] || TPACK_V6.abutDecal[0]]]) {
        const out = end === b.a ? -1 : 1, ex = end.x + dx / L * out * CELL * 0.5, ey = end.y + dy / L * out * CELL * 0.5;   // (past the deck's approach slab)
        const src = mkCanvas(D.w, D.h), sg = src.getContext('2d'), id = sg.createImageData(D.w, D.h), raw = atob(D.b64);
        for (let i = 0; i < raw.length; i++) id.data[i] = raw.charCodeAt(i);
        if (extra.v6p4) {   // (Phase 4: the joints softened (dark lines pulled toward their neighbourhood), the far parts feathered out into the dirt)
          const W = D.w, H = D.h, d = id.data, src0 = Uint8ClampedArray.from(d);
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const p = (y * W + x) * 4; if (!d[p + 3]) continue;
            let a = 0, n = 0; for (let j = -3; j <= 3; j += 3) for (let i = -3; i <= 3; i += 3) { const X = Math.min(W - 1, Math.max(0, x + i)), Y = Math.min(H - 1, Math.max(0, y + j)), q = (Y * W + X) * 4; if (src0[q + 3]) { a += src0[q] + src0[q + 1] + src0[q + 2]; n++; } }
            const m = a / Math.max(1, n) / 3, l = (src0[p] + src0[p + 1] + src0[p + 2]) / 3;
            if (l < m - 12) { const t = 0.6; d[p] += (m * src0[p] / Math.max(1, l) - d[p]) * t; d[p + 1] += (m * src0[p + 1] / Math.max(1, l) - d[p + 1]) * t; d[p + 2] += (m * src0[p + 2] / Math.max(1, l) - d[p + 2]) * t; }
            const dist = Math.hypot((x - D.ax) / (W * 0.62), (y - D.ay) / (H * 0.62));   // (0 at the deck's edge, 1 at about 60% of the piece away)
            d[p + 3] = d[p + 3] * Math.max(0, Math.min(1, (1 - dist) / 0.35));
          }
        }
        sg.putImageData(id, 0, 0);
        // view px per image px: the stone edge spans the deck's width as seen (a world segment W across the deck, in view)
        const [vx, vy] = toView(dy / L * b.w, -dx / L * b.w), k = Math.hypot(vx, vy) * 1.15 / D.span * (extra.v6p4 ? 0.78 : 1);   // (Phase 4: smaller: with the feathering below, about 40% less ground)
        // image px -> view (about the anchor) -> world: the inverse of toView: [c, s/F; -s, c/F]
        const c = VIEW.c, s = VIEW.s, F = VIEW.F, M = [c * k, -s * k, s / F * k, c / F * k];
        const corners = [[0, 0], [D.w, 0], [0, D.h], [D.w, D.h]].map(([u, v]) => [ex + M[0] * (u - D.ax) + M[2] * (v - D.ay), ey + M[1] * (u - D.ax) + M[3] * (v - D.ay)]);
        const x0 = Math.floor(Math.min(...corners.map((q) => q[0]))) - 1, y0 = Math.floor(Math.min(...corners.map((q) => q[1]))) - 1;
        const x1 = Math.ceil(Math.max(...corners.map((q) => q[0]))) + 1, y1 = Math.ceil(Math.max(...corners.map((q) => q[1]))) + 1;
        const cv = mkCanvas((x1 - x0) * GK, (y1 - y0) * GK), g = cv.getContext('2d');
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.setTransform(M[0] * GK, M[1] * GK, M[2] * GK, M[3] * GK, (ex - x0 - M[0] * D.ax - M[2] * D.ay) * GK, (ey - y0 - M[1] * D.ax - M[3] * D.ay) * GK);
        g.drawImage(src, 0, 0);
        abutPics.push({ c: cv, x: x0, y: y0 });
      }
    }
    P = { bridges: bridgePics.concat(abutPics), stamps, trees, low: lowList, shade };
  }
  // Bridges and scenery over that part of the ground, already in g at (ox, oy).
  // K (HD ground): g holds K pixels per world pixel (ox, oy, w, h stay in world pixels).
  function decorate(g, X0, Y0, w, h, ox = 0, oy = 0, K = 1) {
    if (!P) prepare();
    g.save();
    if (K !== 1) g.scale(K, K);
    g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    g.translate(ox - X0, oy - Y0);

    // Timber bridges (drawn once each, in prepare, so every tile gets the same pixels).
    for (const b of P.bridges) g.drawImage(b.c, b.x, b.y, b.c.width / GK, b.c.height / GK);

    // Scenery stamps that reach into this part, shadows first.
    const here = P.stamps.filter((s) => s.x1 > X0 && s.x0 < X0 + w && s.y1 > Y0 && s.y0 < Y0 + h);
    // (an HD picture, _k, at its world size)
    for (const s of here) if (s.s) { g.globalAlpha = 0.45; g.drawImage(s.s.sh, Math.round(s.x + s.s.sox), Math.round(s.y + s.s.soy), picW(s.s.sh), picH(s.s.sh)); g.globalAlpha = 1; }
    for (const s of here) {
      if (s.s) { g.drawImage(s.s.img, Math.round(s.x + s.s.ox), Math.round(s.y + s.s.oy), picW(s.s.img), picH(s.s.img)); continue; }
      if (s.low) { lowGrowth7(g, s); continue; }
      const x = s.x, y = s.y;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 1, y + 1, 5, 2);
      g.fillStyle = '#1f2e15'; g.fillRect(x - 2, y - 2, 5, 3);
      g.fillStyle = snow ? '#e4eaf2' : '#304a1d'; g.fillRect(x - 1, y - 3, 3, 2);   // in winter, snow on the bush
      g.fillStyle = snow ? '#ffffff' : '#46632a'; g.fillRect(x - 1, y - 3, 1, 1);
    }
    g.restore();
    if (P.shade && P.shade.length) shadeTile(g, X0, Y0, w, h, ox, oy, K);
  }
  // V11 Phase 3: the baked shade in this part of the ground: each pixel takes the strongest shade reaching it (a soft
  // ellipse, [x, y, rx, ry, strength] in world px), so overlapping shadows never pile up; darker and a touch greener (the grass
  // shader keeps more of a deep green's light and shade: gl.js), never on water.
  function shadeTile(g, X0, Y0, w, h, ox, oy, K) {
    const list = P.shade.filter((e) => e[0] + e[2] > X0 && e[0] - e[2] < X0 + w && e[1] + e[3] > Y0 && e[1] - e[3] < Y0 + h);
    if (!list.length) return;
    const W = Math.round(w * K), H = Math.round(h * K), S = new Float32Array(W * H);
    for (const [ex, ey, rx, ry, a] of list) {
      const px0 = Math.max(0, Math.floor((ex - rx - X0) * K)), px1 = Math.min(W - 1, Math.ceil((ex + rx - X0) * K)), py0 = Math.max(0, Math.floor((ey - ry - Y0) * K)), py1 = Math.min(H - 1, Math.ceil((ey + ry - Y0) * K));
      for (let py = py0; py <= py1; py++) { const fy = ((py + 0.5) / K + Y0 - ey) / ry; for (let px = px0; px <= px1; px++) {
        const fx = ((px + 0.5) / K + X0 - ex) / rx, d = fx * fx + fy * fy; if (d >= 1) continue;
        const f = 1 - d, v = a * f * f * (3 - 2 * f); if (v > S[py * W + px]) S[py * W + px] = v;
      } }
    }
    const img = g.getImageData(Math.round(ox * K), Math.round(oy * K), W, H), D = img.data;
    for (let i = 0, p = 0; i < S.length; i++, p += 4) {
      const t = S[i]; if (t < 0.01) continue;
      const r = D[p], gg = D[p + 1], b = D[p + 2]; if (b > r && b > gg - 10) continue;   // (water)
      if (Math.abs(r - gg) < 14 && Math.abs(gg - b) < 22) continue;   // (grey: the bridge's deck and the concrete pads, as approved)
      D[p] = r * (1 - 0.62 * t); D[p + 1] = gg * (1 - 0.45 * t); D[p + 2] = b * (1 - 0.55 * t);
    }
    g.putImageData(img, Math.round(ox * K), Math.round(oy * K));
  }
  function paint(g, X0, Y0, w, h, ox = 0, oy = 0, K = 1) {
    const img = g.createImageData(w * K, h * K);
    px.pixels(img.data, X0, Y0, w, h, K);
    g.putImageData(img, ox * K, oy * K);
    decorate(g, X0, Y0, w, h, ox, oy, K);
  }
  return { paint, decorate, rocks: () => { if (!P) prepare(); return P_rocks; }, trees: () => { if (!P) prepare(); return P.trees; }, low: () => { if (!P) prepare(); return P.low; }, stamps: () => { if (!P) prepare(); return P.stamps; }, args: [terr, seed, roads, cliffs, fords, theme, hgt, mesas, extra] };
}
// Wheel ruts along the roads, worked out pixel by pixel (not stroked on the canvas, whose smoothing differs with
// where a picture's edge falls) so they run on unbroken across the ground's tiles. Each rut darkens or lightens a
// pixel once, however many of its segments cover it.
function paintRuts(d, roads, X0, Y0, w, h, K = 1, sp = 1) {   // (sp: the ruts' spread, TERRAIN_TUNE ruts)
  const W = w * K, FX = X0 * K, FY = Y0 * K, FW = (X0 + w) * K, FH = (Y0 + h) * K;   // (HD ground: the fine grid, K per world pixel)
  const mask = new Uint8Array(W * h * K);
  for (const road of roads) {
    if (road.length < 2) continue;
    // (remaster, RM_GROUND: first a packed road bed, lighter and smoother than the earth beside it, with a soft shoulder,
    // then the ruts a little darker, so a road reads as a road at playing zoom)
    const RUTS = typeof RM_GROUND !== 'undefined' && RM_GROUND
      ? [[0, [104, 90, 66], 0.32, 20], [0, [132, 116, 86], 0.5, 15], [-5, [62, 48, 30], 0.55, 2], [5, [62, 48, 30], 0.55, 2], [-3, [176, 158, 120], 0.22, 1], [7, [176, 158, 120], 0.22, 1]]
      : [[-5, [58, 44, 26], 0.45, 2], [5, [58, 44, 26], 0.45, 2], [-4, [170, 150, 110], 0.18, 1], [6, [170, 150, 110], 0.18, 1]];
    for (const [off0, col, a, lw] of RUTS) {
      const off = off0 * sp;
      const pts = road.map((pt, i) => {
        const A = road[Math.min(road.length - 1, i + 1)], B = road[Math.max(0, i - 1)];
        const dx = A.x - B.x, dy = A.y - B.y, l = Math.hypot(dx, dy) || 1;
        return [pt.x - dy / l * off, pt.y + dx / l * off];
      });
      const hit = [];
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        if (Math.max(x0, x1) < X0 - 4 || Math.min(x0, x1) > X0 + w + 4 || Math.max(y0, y1) < Y0 - 4 || Math.min(y0, y1) > Y0 + h + 4) continue;
        const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2 * K) || 1, L = lw * K;
        for (let k = 0; k <= steps; k++) {
          const x = (x0 + (x1 - x0) * k / steps + 0.5) * K - 0.5, y = (y0 + (y1 - y0) * k / steps + 0.5) * K - 0.5;
          for (let py = Math.round(y - L / 2); py < Math.round(y - L / 2) + L; py++) for (let px = Math.round(x - L / 2); px < Math.round(x - L / 2) + L; px++) {
            if (px < FX || py < FY || px >= FW || py >= FH) continue;
            const q = (py - FY) * W + px - FX;
            if (!mask[q]) { mask[q] = 1; hit.push(q); }
          }
        }
      }
      const aa = sp === 1 ? a : a * 0.6;   // (the tune's two ruts: softer lines, the ruts' earth carries them)
      for (const q of hit) { mask[q] = 0; const p = q * 4; d[p] += (col[0] - d[p]) * aa; d[p + 1] += (col[1] - d[p + 1]) * aa; d[p + 2] += (col[2] - d[p + 2]) * aa; }
    }
  }
}
// Bridges stand above the water on piers (looks only; owner's ask through a contributor, 2026-11-27: "pylons and elevated ... so
// ships going under them look natural"). On the ground only what lies on it: the deck's shadow on the water and the stone or
// concrete abutments at each end (bridgeGround). The deck is drawn every frame raised above the water (drawBridges): it climbs
// from the abutments over BRIDGE_RAMP and stands bridgeTop(L) view px up over the middle, on piers (concrete) or pairs of
// piles (timber), with its edge showing (BRIDGE_EDGE px thick). Land units on it are drawn at its height (deckLift, look.js
// standLift); ships under it are drawn before it (ui.js draw, decksOver). The rules do not change: the deck's cells are walked
// and sailed exactly as before.
const BRIDGE_RAMP = 52, BRIDGE_EDGE = 3;
// Every bridge is raised, the longer the higher: 9 to 16 px over the middle.
const bridgeTop = (L) => Math.max(9, Math.min(16, 7 + L / 40));
function bridgeGround(g, L, bw, concrete) {
  const h = bw / 2;
  g.fillStyle = concrete ? 'rgba(10,20,30,0.5)' : 'rgba(10,20,30,0.45)'; g.fillRect(Math.min(BRIDGE_RAMP, L * 0.35) * 0.6, -h + 9, L - Math.min(BRIDGE_RAMP, L * 0.35) * 1.2, bw);   // shadow on the water, cast off the raised deck
  for (const u0 of concrete ? [-8, L - 10] : [-6, L - 10]) {                                // abutments
    const w = concrete ? 18 : 16, e = concrete ? 4 : 3;
    g.fillStyle = concrete ? '#7c7e82' : '#6f6a5e'; g.fillRect(u0, -h - e, w, bw + 2 * e);
    g.fillStyle = concrete ? '#5a5c60' : '#56524a'; g.fillRect(u0, h + e - 2, w, 2);
    if (concrete) { g.fillStyle = '#9a9ca0'; g.fillRect(u0, -h - e, w, 1); }
  }
}
// The deck's top, along +x from 0 to L, bw wide, in its own picture (bridgeDeckPic). Timber: planks, edge beams and rail posts.
function timberDeck(g, L, bw) {
  g.fillStyle = '#6b5638'; g.fillRect(0, -bw / 2, L, bw);
  for (let x = 0, i = 0; x < L; x += 3, i++) {
    g.fillStyle = ['#7a6342', '#634f33', '#705a3b', '#5a4730'][(i * 7 + (i >> 2)) % 4];
    g.fillRect(x, -bw / 2 + 2, 2, bw - 4);
  }
  g.fillStyle = '#3a2d1d'; g.fillRect(0, -bw / 2, L, 2); g.fillRect(0, bw / 2 - 2, L, 2);
  for (let x = 2; x < L; x += 10) { g.fillStyle = '#2a2015'; g.fillRect(x, -bw / 2 - 1, 2, 3); g.fillRect(x, bw / 2 - 2, 2, 3); }
}
// Concrete: a pale speckled deck with expansion joints and worn wheel tracks, kerbs and parapets with their posts. In winter, snow
// banked against the parapets and slush in the tracks.
function concreteDeck(g, L, bw, seed, snow) {
  const r = rng(seed ^ 0x6c1e2b), h = bw / 2;
  const deck = [[132, 134, 138], [142, 144, 148], [150, 152, 156], [124, 126, 130]];
  for (let y = -h; y < h; y++) for (let x = 0; x < L; x++) {
    const v = r(), t = deck[v < 0.55 ? 1 : v < 0.8 ? 2 : v < 0.95 ? 0 : 3];
    g.fillStyle = `rgb(${t[0]},${t[1]},${t[2]})`; g.fillRect(x, y, 1, 1);
  }
  for (const v of [-h * 0.42, h * 0.42]) {                                                  // worn wheel tracks (slush in winter)
    for (let x = 0; x < L; x++) if (r() < 0.85) { g.fillStyle = snow ? (r() < 0.5 ? '#8a8784' : '#7c7976') : (r() < 0.5 ? '#7a7c80' : '#828488'); g.fillRect(x, Math.round(v - 2 + r() * 1.2), 1, 4); }
  }
  for (let x = 24; x < L - 8; x += 32) { g.fillStyle = '#5e6064'; g.fillRect(x, -h + 4, 1, bw - 8); g.fillStyle = '#a4a6aa'; g.fillRect(x + 1, -h + 4, 1, bw - 8); }   // expansion joints
  // Parapets: a pale top, a dark outer face, posts along them.
  for (const [y0, out] of [[-h, -1], [h - 4, 1]]) {
    g.fillStyle = '#b6b8bc'; g.fillRect(0, y0, L, 4);
    g.fillStyle = '#d2d4d8'; g.fillRect(0, y0 + 1, L, 1);
    g.fillStyle = '#3e4044'; g.fillRect(0, out < 0 ? y0 - 1 : y0 + 4, L, 1);
    g.fillStyle = '#7a7c80'; g.fillRect(0, out < 0 ? y0 + 4 : y0 - 1, L, 1);              // the kerb's shadow on the deck
    for (let x = 4; x < L - 2; x += 12) { g.fillStyle = '#5a5c60'; g.fillRect(x, y0, 2, 4); }
  }
  if (snow) {   // snow banked against the parapets and on their tops
    for (const [y0, dir] of [[-h + 4, 1], [h - 5, -1]]) for (let x = 0; x < L; x++) {
      const deep = 1 + Math.floor(r() * 3);
      for (let k = 0; k < deep; k++) { g.fillStyle = k === deep - 1 ? '#c9d1dd' : '#e6ecf3'; g.fillRect(x, y0 + dir * k, 1, 1); }
      if (r() < 0.5) { g.fillStyle = '#f1f5fa'; g.fillRect(x, dir > 0 ? -h + 1 : h - 3, 1, 1); }
    }
  }
}

// The whole ground in one picture (tests and tools; the game paints it in tiles, makeGround).
function paintTerrain(terr, seed, roads, bridges, cliffs, fords, theme, bridgeKind, hgt = typeof G !== 'undefined' && G ? G.hgt : null) {
  const c = mkCanvas(WORLD, WORLD);
  groundPainter(terr, seed, roads, bridges, cliffs, fords, theme, bridgeKind, hgt).paint(c.getContext('2d'), 0, 0, WORLD, WORLD);
  return c;
}

// The stones of a ford's bed: one in most 8-pixel squares, jittered, 2 to 5 pixels across. Returns the
// offset from the stone's middle (scaled to its size) and its tone, or null between stones.
function fordStone(x, y, seed) {
  const S = 8, gi = Math.floor(x / S), gj = Math.floor(y / S);
  const hs = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + seed, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) {
    if (hs(i, j, 1) > 0.78) continue;
    const big = hs(i, j, 5) > 0.85, rad = big ? 4.5 + hs(i, j, 4) * 2 : 2 + hs(i, j, 4) * 2.6;
    const dx = (x - (i + 0.15 + 0.7 * hs(i, j, 2)) * S) / rad, dy = (y - (j + 0.15 + 0.7 * hs(i, j, 3)) * S) / (rad * 0.8);
    if (dx * dx + dy * dy < 1) return [dx, dy, hs(i, j, 6)];
  }
  return null;
}

// Cliffs (cliff cells of a fixed-layout map): painted into the ground as a continuous rocky ridge.
// The ground rises to a jagged crest over the cliff cells (a height field with noise), and the slopes are shaded as if lit from the upper left,
// in browns and tans, with a shadow on the ground below and loose scree at the foot.
const CLIFF_H = 16;
// For each cell within 2 of a cliff cell, the middles (world pixels) of the cliff cells that raise it.
function cliffCells(terr, cliffs) {
  const isC = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && terr[y * MAP + x] === 3 && cliffs[y * MAP + x];
  const cells = new Map(), R = 2;
  for (let cy = 0; cy < MAP; cy++) for (let cx = 0; cx < MAP; cx++) {
    if (!isC(cx, cy)) continue;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const x = cx + i, y = cy + j;
      if (x < 0 || y < 0 || x >= MAP || y >= MAP) continue;
      let l = cells.get(y * MAP + x); if (!l) cells.set(y * MAP + x, l = []);
      l.push((cx + 0.5) * CELL, (cy + 0.5) * CELL);
    }
  }
  return cells;
}
// Paints the cliffs over the part of the ground in d (w x h pixels from world X0, Y0).
// K (HD ground): K x K pixels per world pixel in d; the heights are worked out on that fine grid (xf, yf), at each small
// pixel's middle (world (xf + 0.5) / K - 0.5). K 1: as before.
function paintCliffs(d, cells, seed, snow, X0, Y0, w, h, flush, K = 1) {
  // Value noise on an unbounded lattice.
  const hash = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + seed, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, s, k) => {
    const fx = x / s, fy = y / s, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
    const a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), e = hash(i + 1, j + 1, k);
    return (a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v;
  };
  // The ridge: every cliff cell spreads a soft mound; where the mounds add up past a threshold the
  // ground rises, so lines, corners and doubled lines all merge into one ridge with a jagged edge.
  const SIG2 = 2 * 10 * 10;
  const height = (x, y) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    const l = cx >= 0 && cy >= 0 && cx < MAP && cy < MAP && cells.get(cy * MAP + cx);
    if (!l) return 0;
    let o = 0;
    for (let i = 0; i < l.length; i += 2) { const dx = x - l[i], dy = y - l[i + 1]; o += Math.exp(-(dx * dx + dy * dy) / SIG2); }
    o += (vn(x, y, 11, 1) - 0.5) * 0.75 + (vn(x, y, 4, 7) - 0.5) * 0.3 + (vn(x, y, 1.6, 2) - 0.5) * 0.12;   // ragged edge
    const q = (o - 0.5) / 0.5;
    if (q <= 0) return 0;
    const f = Math.min(1, q * 2.5);   // crags and facets fade in from the foot
    return CLIFF_H * Math.pow(q, 0.7) * (0.75 + 0.5 * vn(x, y, 16, 3)) + ((vn(x, y, 5, 4) - 0.5) * 7 + (vn(x, y, 2, 6) - 0.5) * 2.5) * f;
  };
  // Winter: grey rock, its sunlit faces and tops under snow.
  const ROCK = snow ? [[40, 42, 50], [58, 60, 68], [80, 82, 92], [104, 106, 116], [150, 156, 170], [206, 214, 226], [236, 240, 247]]
    : [[44, 34, 26], [62, 49, 36], [84, 67, 49], [108, 88, 65], [134, 112, 84], [162, 139, 106], [190, 168, 132]];
  const lx = -0.55, ly = -0.65, lz = 0.52;   // towards the light
  // Work the height out once per pixel (only cells near a cliff can rise) over this part and a margin (the
  // shading looks one pixel round, the ridge's shadow 6 up and to the left), then shade from that.
  const wd = (f) => (K === 1 ? f : (f + 0.5) / K - 0.5), CK = CELL * K;   // a fine pixel's world spot; a cell in fine pixels
  const MX0 = (X0 - 6) * K, MY0 = (Y0 - 7) * K, MW = (w + 8) * K, MH = (h + 9) * K, hts = new Float32Array(MW * MH);
  let any = false;
  for (let cy = Math.floor(MY0 / CK); cy <= Math.floor((MY0 + MH - 1) / CK); cy++) for (let cx = Math.floor(MX0 / CK); cx <= Math.floor((MX0 + MW - 1) / CK); cx++) {
    if (cx < 0 || cy < 0 || cx >= MAP || cy >= MAP || !cells.has(cy * MAP + cx)) continue;
    any = true;
    for (let y = Math.max(MY0, cy * CK); y < Math.min(MY0 + MH, (cy + 1) * CK); y++) for (let x = Math.max(MX0, cx * CK); x < Math.min(MX0 + MW, (cx + 1) * CK); x++) hts[(y - MY0) * MW + x - MX0] = height(wd(x), wd(y));
  }
  if (!any) return;
  const WK = WORLD * K, H = (x, y) => (x < 0 || y < 0 || x >= WK || y >= WK ? 0 : hts[(y - MY0) * MW + x - MX0]);
  for (let y = Y0 * K; y < (Y0 + h) * K; y++) for (let x = X0 * K; x < (X0 + w) * K; x++) {
    if (!cells.has(Math.floor(y / CK) * MAP + Math.floor(x / CK))) continue;
    if (flush && flush(wd(x), wd(y))) continue;   // (a mesa's level top: its crags draw the rim)
    const p = ((y - Y0 * K) * w * K + x - X0 * K) * 4, hh = H(x, y), sp = hash(x, y, 9);
    if (hh <= 0.4) {
      const sh = H(x - 5 * K, y - 6 * K);   // the ridge's shadow on the ground below it
      if (sh > 5) { const k = sh > 9 ? 0.55 : 0.7; d[p] *= k; d[p + 1] *= k; d[p + 2] *= k; }
      else if (hh > 0 && sp < 0.35) { const t = ROCK[1 + Math.floor(sp * 8)]; d[p] = t[0]; d[p + 1] = t[1]; d[p + 2] = t[2]; }   // scree
      continue;
    }
    const gx = (H(x + 1, y) - H(x - 1, y)) * K, gy = (H(x, y + 1) - H(x, y - 1)) * K;
    const nl = Math.hypot(gx * 0.5, gy * 0.5, 1), lit = (-gx * 0.5 * lx - gy * 0.5 * ly + lz) / nl;
    let v = 2.3 + (lit - lz) * 7 + hh / CLIFF_H * 1.2 + (sp - 0.5) * 0.6;   // flat ground mid-brown, sunlit faces tan, the rest dark
    if (vn(wd(x), wd(y), 4, 5) > 0.72) v -= 1.2;   // cracks and gullies
    const t = ROCK[Math.max(0, Math.min(ROCK.length - 1, Math.floor(v)))];
    const a = Math.min(1, (hh - 0.4) * 1.5);   // the foot blends into the ground
    d[p] += (t[0] - d[p]) * a; d[p + 1] += (t[1] - d[p + 1]) * a; d[p + 2] += (t[2] - d[p + 2]) * a;
  }
}

// Permanent marks burnt into the terrain: a crater with a lit rim and scattered soot.
function scorch(tg, x, y, rad, seed) {
  const r = rng(seed);
  for (let i = 0; i < rad * 5; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad * 1.3;
    tg.fillStyle = r() < 0.5 ? 'rgba(18,14,10,0.28)' : 'rgba(40,32,24,0.28)';
    tg.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.8), 2, 1);
  }
  if (rad > 7) {
    tg.fillStyle = 'rgba(20,16,12,0.45)';
    tg.beginPath(); tg.ellipse(x, y, rad * 0.45, rad * 0.32, 0, 0, 7); tg.fill();
    tg.strokeStyle = 'rgba(150,130,100,0.25)'; tg.lineWidth = 1;
    tg.beginPath(); tg.ellipse(x + 0.5, y + 0.5, rad * 0.5, rad * 0.36, 0, 0.2, 2.6); tg.stroke();
  }
}
// Shell crater: thrown-out earth, a raised rim, a dark pit whose far wall catches the light.
function crater(tg, x, y, rad, seed, dig) {
  // A crater that digs the ground (world.js digCrater, dig set): the shaded bowl (lookfx.js craterPic), painted into the
  // ground here like every other mark, so the wreck or body baked after it lies on top. (It used to be drawn over the
  // finished ground every frame, lookCraters, and hid the wreck of every vehicle, whose death digs one under it.)
  if (dig && typeof LOOK !== 'undefined' && LOOK.craters && typeof craterPic === 'function') {
    const X = Math.round(x), Y = Math.round(y), h = ((X * 73856093) ^ (Y * 19349663)) >>> 0;
    const K = tg._gk || 1, pic = craterPic(h % CRATER_VAR, typeof mapTheme === 'function' && mapTheme(G.mapId) === 'snow', rad >= 8, K);   // (HD ground: at its detail)
    const s = rad >= 8 ? 0.85 + Math.min(0.4, (rad - 8) * 0.12) : 0.8 + (rad - 5) * 0.1, w = pic.width / K * s;   // (digCrater's bowl: about this size)
    const sm = tg.imageSmoothingEnabled; tg.imageSmoothingEnabled = false;
    tg.drawImage(pic, Math.round(X - w / 2), Math.round(Y - w / 2), w, w);
    tg.imageSmoothingEnabled = sm;
    return;
  }
  const r = rng(seed), ry = rad * 0.7;
  const oval = (cx, cy, rx, ryy, col) => { tg.fillStyle = col; tg.beginPath(); tg.ellipse(cx, cy, rx, ryy, 0, 0, 7); tg.fill(); };
  for (let i = 0; i < rad * 6; i++) {
    const a = r() * Math.PI * 2, d = rad * (0.9 + r() * 0.9);
    tg.fillStyle = r() < 0.5 ? 'rgba(92,74,52,0.55)' : 'rgba(58,46,32,0.55)';
    tg.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.7), r() < 0.3 ? 2 : 1, 1);
  }
  oval(x, y, rad, ry, 'rgba(106,88,62,0.6)');
  oval(x - rad * 0.08, y - ry * 0.06, rad * 0.78, ry * 0.76, 'rgba(30,24,17,0.78)');
  oval(x + rad * 0.2, y + ry * 0.08, rad * 0.48, ry * 0.44, 'rgba(84,67,48,0.5)');
  oval(x - rad * 0.06, y, rad * 0.36, ry * 0.3, 'rgba(16,12,8,0.6)');
}
// Painted into the ground so that on screen it looks just as it did standing on the battle view (iso view): fn draws
// as on the view (sprites, pixels and lines upright at their spots, uprightCtx) into a scratch picture seen through the
// view's turn and squash, and that picture goes into the ground through the inverse, which the ground's own transform
// undoes. Before, a wreck was rendered flat from straight above and a body's pixels and a turret's picture were laid
// in world coordinates, so on the turned, squashed ground they showed as dark slabs and smears.
// R: half the scratch picture's size, in screen pixels (the world box it can reach is about R / VIEW.F each way).
let standPic = null;
// HD ground (tg._gk, set by makeGround's markPic): the scratch picture at the ground's pixels per world pixel, and the
// pictures in it the HD ones (charred, dimmed keep them), so a wreck is as sharp as the units.
function standOnGround(tg, x, y, R, fn) {
  const K = tg._gk || 1, S = 2 * R, SK = S * K;
  if (!standPic || standPic.width < SK) standPic = mkCanvas(SK, SK);
  const g = uprightCtx(standPic.getContext('2d')), c = VIEW.c, s = VIEW.s, F = VIEW.F;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, standPic.width, standPic.height);
  g.setTransform(K * c, K * s * F, -K * s, K * c * F, K * (R - (c * x - s * y)), K * (R - (s * F * x + c * F * y)));
  g.upright = true; g._px = K;
  try { fn(g); } finally { g.upright = false; g._px = 1; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setTransform(1, 0, 0, 1, 0, 0); }
  tg.save();
  tg.translate(x, y); tg.transform(c, -s, s / F, c / F, 0, 0);
  tg.imageSmoothingEnabled = K > 1;   // (restored with the rest; HD ground: the picture is at the ground's own scale, but turned)
  tg.drawImage(standPic, 0, 0, SK, SK, -R, -R, S, S);
  tg.restore();
}
// A burnt-out wreck painted into the ground, so it stays for the rest of the battle: the burning hull as it stood (drawHusk).
// seed: the char pattern (given by the marks list, so a tile painted again shows the same wreck).
function bakeWreck(tg, x, y, def, face, tface, noTurret, seed = (Math.random() * 1e6) | 0) {
  if (!def) return;   // (a wreck kept by a co-op save from before 2026-12-02 lost its unit: save.js plain)
  const fake = { def, face, tface, load: 0 };
  const hs = hullSprite(fake, BURNT), ts = !noTurret && turretSprite(fake, BURNT);
  standOnGround(tg, x, y, 48, (g) => {
    if (hs.sh) { g.globalAlpha = 0.45; g.drawImage(hs.sh, Math.round(x + hs.sox), Math.round(y + hs.soy)); g.globalAlpha = 1; }
    g.drawImage(charred(hs.img, seed), Math.round(x + hs.ox), Math.round(y + hs.oy));
    if (ts) { const [tx, ty] = liftPt(x, y, turretZ(def) * VK); g.drawImage(charred(ts.img, seed + 1), Math.round(tx + ts.ox), Math.round(ty + ts.oy)); }
  });
}
// An abandoned neutral vehicle (rank.js G.hulks, Vehicle Seizure prototype): the vehicle in faded grey, lying still, with a white
// salvage mark on it and, while a Salvager works on it, a bar of how far along it is.
const ABANDONED = { key: 'aband', main: '#77756a', light: '#8e8b7d', dark: '#55534a', deep: '#33322c' };
function drawHulk(g, h) {
  const def = UNIT_DEFS[h.type];
  if (!def) return;
  const fake = { def, face: h.face, tface: h.face + 0.4, load: 0 };
  blit(g, hullSprite(fake, ABANDONED), h.x, h.y);
  const ts = def.draw === 'tank' || def.draw === 'jeep' ? turretSprite(fake, ABANDONED) : null;
  if (ts) { const [tx, ty] = liftPt(h.x, h.y, turretZ(def) * VK); g.drawImage(ts.img, Math.round(tx + ts.ox), Math.round(ty + ts.oy)); }
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1;
  g.strokeRect(Math.round(h.x - 3) + 0.5, Math.round(h.y - 16) + 0.5, 6, 5); g.beginPath(); g.moveTo(h.x - 3, h.y - 16); g.lineTo(h.x + 3, h.y - 11); g.stroke();
  if (h.work > 0) {
    const sz = UNIT_DEFS.salvager.seize, k = Math.min(1, h.work / sz);
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(Math.round(h.x - 10), Math.round(h.y + 10), 20, 3);
    g.fillStyle = '#ebc878'; g.fillRect(Math.round(h.x - 10), Math.round(h.y + 10), Math.round(20 * k), 3);
  }
}
// A turret blown off by a cook-off, charred, at its height above the ground and turned by rot.
function turretImg(fx) {
  if (!fx.img) fx.img = charred(turretSprite({ def: fx.def, tface: fx.tface }, BURNT).img, fx.seed);
  return fx.img;
}
function drawTurretAt(g, fx, z) {
  const img = turretImg(fx);
  const [tx, ty] = liftPt(fx.x, fx.y, z + 3);
  g.save(); g.translate(Math.round(tx), Math.round(ty)); g.rotate(fx.rot);
  g.drawImage(img, -Math.round(picW(img) / 2), -Math.round(picH(img) / 2));
  g.restore();
}
function bakeTurret(tg, fx) {
  tg.fillStyle = 'rgba(0,0,0,0.35)';
  tg.beginPath(); tg.ellipse(fx.x + 2, fx.y + 1, 9, 4, 0, 0, 7); tg.fill();
  standOnGround(tg, fx.x, fx.y, 24, (g) => drawTurretAt(g, fx, 0));
}
// A fallen soldier: the unit's own sprite tipped onto its side, a shade darker, over a dark stain.
function bakeCorpse(tg, u, seed, angle) {
  const r = rng(seed), s = infSprite({ type: u.type, faction: u.faction, face: u.face }, palFor(u.faction), 0);
  const a = angle !== undefined ? angle : (r() < 0.5 ? -1 : 1) * (Math.PI / 2) + (r() - 0.5) * 0.5, side = Math.sin(a) >= 0 ? 1 : -1;
  const x = Math.round(u.x), y = Math.round(u.y);
  tg.fillStyle = 'rgba(70,14,10,0.5)';
  const k = INF_SCALE;
  tg.beginPath(); tg.ellipse(x + side * 6 * k, y + 1, (6 + r() * 2) * k, 3 * k, 0, 0, 7); tg.fill();
  tg.fillStyle = 'rgba(0,0,0,0.28)';
  tg.beginPath(); tg.ellipse(x + side * 7 * k, y + 2 * k, 9 * k, 3 * k, 0, 0, 7); tg.fill();
  tg.save();
  tg.translate(x, y + 1); tg.rotate(a);
  const img = dimmed(s.img);
  tg.drawImage(img, Math.round(s.ox), Math.round(s.oy), picW(img), picH(img));
  tg.restore();
}
// A ragdoll's body, drawn limb by limb from its joints in the uniform's colours (and its
// loose weapon), nearest the camera last.
const cssOf = (c) => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c;
function drawRagBody(g, fx) {
  const pal = palFor(fx.faction), K = infKit(pal, fx.faction), P = fx.P, burnt = fx.burnt;
  const tunic = burnt ? BURNT.main : pal.main, sleeve = burnt ? BURNT.dark : cssOf(shadeInt(pal.main, 0.86));
  const pants = burnt ? BURNT.deep : cssOf(K.pants), skin = burnt ? '#3a2e26' : K.skin;
  const head = fx.unitType === 'pilot' ? '#cfcab8' : fx.unitType === 'technician' ? '#4a3a2a' : fx.unitType === 'grenadier' ? '#5d6236' : cssOf(K.helm);
  const L = (i) => liftPt(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), X = (i) => L(i)[0], Y = (i) => L(i)[1], Zk = (i) => P[i * 3 + 2] * 4 + P[i * 3 + 1];
  const parts = [], hd = FRAME_ART > 1, ol = hd ? 0.5 : 1;   // (HD: a half-pixel outline, as the HD soldiers' sprites have)
  const seg = (i, j, w, col) => parts.push({ k: (Zk(i) + Zk(j)) / 2, f: (dark) => pxLine(g, X(i), Y(i), X(j), Y(j), dark ? w + ol : w, dark ? '#16120e' : col) });
  seg(2, 7, 1, pants); seg(7, 9, 1, pants); seg(2, 8, 1, pants); seg(8, 10, 1, pants);   // (thin: soldiers are drawn at INF_SCALE)
  seg(1, 2, 2, tunic); seg(3, 4, 2, tunic); seg(3, 5, 1, sleeve); seg(4, 6, 1, sleeve);
  if (fx.gun) {
    const q = fx.gun.P, rk = fx.unitType === 'rocket';
    parts.push({ k: (q[2] + q[5]) * 2 + (q[1] + q[4]) / 2, f: (dark) => pxLine(g, ...liftPt(q[0], q[1], q[2]), ...liftPt(q[3], q[4], q[5]), (rk ? 2 : 1) + (dark ? ol : 0), dark ? '#16120e' : rk ? '#56603a' : C.gun) });
  }
  parts.sort((a, b) => a.k - b.k);
  for (const p of parts) p.f(true);
  for (const p of parts) p.f(false);
  // Boots, hands, then the head with its helmet on the side away from the neck.
  const hx = X(0), hy = Y(0), ux = hx - X(1), uy = hy - Y(1), ul = Math.hypot(ux, uy) || 1;
  if (hd) {   // HD: boots, hands and a round head with its helmet, at the frame's half pixels
    const R = frameRound, dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(R(x * 2) / 2, R(y * 2) / 2, r, 0, 7); g.fill(); };
    g.fillStyle = '#121210';
    for (const i of [9, 10]) g.fillRect(R(X(i) - 0.75), R(Y(i) - 0.75), 1.5, 1.5);
    g.fillStyle = skin;
    for (const i of [5, 6]) g.fillRect(R(X(i) - 0.5), R(Y(i) - 0.5), 1, 1);
    dot(hx, hy, 1.5, '#16120e'); dot(hx, hy, 1.1, skin);
    dot(hx + ux / ul * 0.6, hy + uy / ul * 0.6, 1.05, burnt ? BURNT.light : head);
    return;
  }
  g.fillStyle = '#121210';
  for (const i of [9, 10]) g.fillRect(Math.round(X(i) - 1), Math.round(Y(i) - 1), 2, 2);
  g.fillStyle = skin;
  for (const i of [5, 6]) g.fillRect(Math.round(X(i)), Math.round(Y(i)), 1, 1);
  g.fillStyle = '#16120e'; g.fillRect(Math.round(hx - 1.5), Math.round(hy - 1.5), 3, 3);
  g.fillStyle = skin; g.fillRect(Math.round(hx - 1), Math.round(hy - 1), 2, 2);
  g.fillStyle = burnt ? BURNT.light : head;
  g.fillRect(Math.round(hx + ux / ul - 1), Math.round(hy + uy / ul - 1), 2, 2);
}
// A pool of blood spreading from under the chest: a few overlapping blots, darker at the edge,
// with a glint of wet highlight. k runs from 0 (just started) to 1 (full size).
function drawPool(g, fx, k, sq) {   // (sq: the size given, to a quarter of a pixel: drawEffect 'ragdoll', GLR.opt.bpool)
  const P = fx.P, pl = fx.pool, r = rng(pl.seed), s = sq !== undefined ? sq : pl.r * (1 - (1 - k) * (1 - k));
  if (s < 0.6) return;
  // Centred under the chest but running out to one side, as blood pools away from a body.
  const cx = (P[3] + P[6]) / 2 * 0.6 + P[6] * 0.4 + Math.cos(pl.a) * s * 0.75, cy = (P[4] + P[7]) / 2 * 0.6 + P[7] * 0.4 + Math.sin(pl.a) * s * 0.55;
  const blots = [];
  for (let i = 0; i < 6; i++) blots.push([(r() - 0.5) * s * 1.1, (r() - 0.5) * s * 0.7, s * (0.45 + r() * 0.45)]);
  for (const [col, grow] of [['rgba(54,6,6,0.88)', 0.7], ['rgba(106,14,10,0.9)', 0]]) {
    g.fillStyle = col;
    for (const [ox, oy, rr] of blots) { g.beginPath(); g.ellipse(cx + ox, cy + oy, rr + grow, (rr + grow) * 0.62, 0, 0, 7); g.fill(); }
  }
  g.fillStyle = 'rgba(190,70,60,0.5)';
  g.fillRect(Math.round(cx - s * 0.3), Math.round(cy - s * 0.25), s > 3 ? 2 : 1, 1);
}
// Pixel-crisp line with a square brush.
// In an HD frame (FRAME_RS 2) it steps and sits on the frame's half pixels, so a slanted limb is smooth, not stair-stepped.
function pxLine(g, x0, y0, x1, y1, w, col) {
  g.fillStyle = col;
  const rs = FRAME_ART, n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * rs));
  // (round 6, 2026-12-16, GLR.opt.pxl: a body's limbs were about 150 quads each, a quarter of a big battle's frame. Lying on
  // the ground's plane, squares in a row or a column that touch are drawn as the one rectangle they cover, the same pixels.
  // Only when nothing shows through where they overlap: an opaque colour at full alpha)
  const merge = g.globalAlpha === 1 && col.length === 7 && col[0] === '#' && typeof GLR === 'object' && GLR.opt && GLR.opt.pxl !== false;
  if (merge && g.upright && !g._px && GLR.recOn && GLR.recOn(g)) {
    // Standing up (g.upright: each square drawn unscaled at the screen spot its middle projects to; bodies, as effects are): the
    // squares no longer line up in rows, so the shape they sweep from the first to the last is filled as one polygon instead,
    // the hull of the two end squares (2 quads, not one a half pixel). The same outline but for the half-pixel steps along a
    // slanted limb, which the HD frame was meant to smooth anyway.
    const m = g.getTransform(), h = w / 2, ax = artRound(x0 - h) + h, ay = artRound(y0 - h) + h, bx = artRound(x1 - h) + h, by = artRound(y1 - h) + h;
    const AX = m.a * ax + m.c * ay + m.e, AY = m.b * ax + m.d * ay + m.f, BX = m.a * bx + m.c * by + m.e, BY = m.b * bx + m.d * by + m.f;
    const pts = [[AX - h, AY - h], [AX + h, AY - h], [AX + h, AY + h], [AX - h, AY + h], [BX - h, BY - h], [BX + h, BY - h], [BX + h, BY + h], [BX - h, BY + h]];
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
    for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    const H = lo.slice(0, -1).concat(hi.slice(0, -1));
    g.upright = false; g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath(); g.moveTo(H[0][0], H[0][1]); for (let i = 1; i < H.length; i++) g.lineTo(H[i][0], H[i][1]); g.closePath(); g.fill();
    g.setTransform(m); g.upright = true;
    return;
  }
  if (merge && !g.upright) {
    let ax = 0, ay = 0, bx = 0, by = 0;
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n, sx = artRound(x - w / 2), sy = artRound(y - w / 2);
      if (k && sy === ay && sy + w === by && sx <= bx && sx + w >= ax) { if (sx < ax) ax = sx; if (sx + w > bx) bx = sx + w; continue; }
      if (k && sx === ax && sx + w === bx && sy <= by && sy + w >= ay) { if (sy < ay) ay = sy; if (sy + w > by) by = sy + w; continue; }
      if (k) g.fillRect(ax, ay, bx - ax, by - ay);
      ax = sx; ay = sy; bx = sx + w; by = sy + w;
    }
    g.fillRect(ax, ay, bx - ax, by - ay);
    return;
  }
  for (let k = 0; k <= n; k++) {
    const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
    g.fillRect(artRound(x - w / 2), artRound(y - w / 2), w, w);
  }
}
// A settled ragdoll painted into the ground for good: a dark stain, then the body a shade dimmer.
function bakeRagdoll(tg, fx) {
  drawVar = fx.v | 0;
  const P = fx.P, cx = Math.round(P[6]), cy = Math.round(P[7]), R = 26;
  if (fx.pool) drawPool(tg, fx, 1);
  else {   // a scorched patch under a burnt body
    tg.fillStyle = 'rgba(20,16,12,0.45)';
    tg.beginPath(); tg.ellipse((P[3] + P[6]) / 2, (P[4] + P[7]) / 2 + 1, 5, 3, Math.atan2(P[4] - P[7], P[3] - P[6]), 0, 7); tg.fill();
  }
  standOnGround(tg, cx, cy, R, (g) => {   // the body as it lay on the view (drawEffect 'ragdoll'), a shade dimmer
    drawRagBody(g, fx);
    g.upright = false; g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(20,16,12,0.28)'; g.fillRect(0, 0, R * 2 * (g._px || 1), R * 2 * (g._px || 1));
  });
}
function dimmed(img) {
  img = GK > 1 ? img : sdPic(img);   // (HD ground: kept at its own pixels, _k)
  const c = mkCanvas(img.width, img.height), g = c.getContext('2d');
  if (img._k > 1) c._k = img._k;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(20,16,12,0.28)'; g.fillRect(0, 0, c.width, c.height);
  return c;
}

// Blackened, soot-streaked copy of a sprite, with a few rust patches.
// The charred look of a wreck's sprite: one of CHAR_LOOKS per sprite, kept (it was a new canvas and hundreds of
// small fills for every wreck, each time a tile with wrecks was painted again: a stall on iPhones).
const CHAR_LOOKS = 4, charMemo = new WeakMap();
function charred(img, seed) {
  let looks = charMemo.get(img);
  if (!looks) charMemo.set(img, looks = []);
  const v = ((seed % CHAR_LOOKS) + CHAR_LOOKS) % CHAR_LOOKS;
  return looks[v] || (looks[v] = charredLook(img, v * 7919 + 13));
}
function charredLook(img, seed) {
  img = GK > 1 ? img : sdPic(img);   // (painted into the ground, at one pixel per world pixel; HD ground: at its own, _k)
  const r = rng(seed), c = mkCanvas(img.width, img.height), g = c.getContext('2d');
  c._ox = img._ox; c._oy = img._oy;   // (still a sprite to uprightCtx)
  if (img._k > 1) c._k = img._k;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(22,18,14,0.62)'; g.fillRect(0, 0, c.width, c.height);
  const ck = c._k || 1;   // (HD: the soot flecks at world size, as before)
  for (let i = 0; i < c.width * c.height / 14 / (ck * ck); i++) {
    const v = r();
    g.fillStyle = v < 0.5 ? 'rgba(8,6,4,0.55)' : v < 0.8 ? 'rgba(96,52,26,0.45)' : 'rgba(120,112,100,0.3)';
    g.fillRect(((r() * c.width / ck) | 0) * ck, ((r() * c.height / ck) | 0) * ck, (1 + (r() * 2 | 0)) * ck, ck);
  }
  return c;
}

// Worn earth around a structure, like the dirt aprons of classic bases.
function bibDecal(tg, x, y, w, h, seed, type) {   // type: the structure's (look.js concreteDecal; older marks have none)
  if (typeof LOOK !== 'undefined' && LOOK.concrete) return concreteDecal(tg, x, y, w, h, seed, type);   // (look.js prototype, off by default)
  const r = rng(seed), M = 9;
  const tones = snowy() ? [[92, 90, 88], [108, 105, 102], [124, 122, 119], [142, 140, 138]] : [[66, 56, 42], [79, 67, 49], [92, 78, 57], [105, 90, 66]];   // winter: trodden slush
  // Worked out as pixels and drawn in one go (a pixel at a time, a large pad took 15 ms on a slow phone).
  const W = w + 2 * M, H = h + 2 * M;
  if (!bibPic || bibPic.width < W || bibPic.height < H) bibPic = mkCanvas(Math.max(W, bibPic ? bibPic.width : 0), Math.max(H, bibPic ? bibPic.height : 0));   // one picture, kept
  const c = bibPic, g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  for (let py = y - M, q = 0; py < y + h + M; py++) for (let px = x - M; px < x + w + M; px++, q += 4) {
    const dx = Math.max(x - px, 0, px - (x + w - 1)), dy = Math.max(y - py, 0, py - (y + h - 1));
    const dd = Math.hypot(dx, dy) / M;
    if (r() < 1.05 - dd * 1.1) { const t = tones[Math.floor(r() * 4)]; d[q] = t[0]; d[q + 1] = t[1]; d[q + 2] = t[2]; d[q + 3] = 255; }
  }
  g.putImageData(img, 0, 0);
  tg.drawImage(c, 0, 0, W, H, x - M, y - M, W, H);
}
let bibPic = null;
// A Service Depot's repair pad, painted on the ground in front of it: concrete inside a yellow and
// black border, with a white cross.
function padDecal(tg, x, y) {
  if (typeof LOOK !== 'undefined' && LOOK.hills) return;   // (look test: on raised ground the flat pad sat crooked under the depot; owner: remove it)
  tg.fillStyle = '#6b6b63'; tg.fillRect(x, y, CELL, CELL);
  for (let i = 0; i < CELL; i++) for (const [px, py] of [[x + i, y], [x + i, y + CELL - 1], [x, y + i], [x + CELL - 1, y + i]]) {
    tg.fillStyle = ((px + py) >> 1) % 2 ? '#d8b13a' : '#1d1d1a'; tg.fillRect(px, py, 1, 1);
  }
  tg.fillStyle = '#d9d6c8'; tg.fillRect(x + 10, y + 5, 4, 14); tg.fillRect(x + 5, y + 10, 14, 4);
}
function rubble(tg, x, y, w, h, seed) {
  const r = rng(seed), cx = x + w / 2, cy = y + h / 2;
  for (let i = 0; i < (w * h) / 9; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const px = cx + Math.cos(a) * d * w * 0.5, py = cy + Math.sin(a) * d * h * 0.5;
    tg.fillStyle = d < 0.6 ? 'rgba(28,24,20,0.35)' : 'rgba(40,34,26,0.2)';
    tg.fillRect(Math.round(px), Math.round(py), 3, 2);
  }
  for (let i = 0; i < (w * h) / 30; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.8;
    const px = Math.round(cx + Math.cos(a) * d * w * 0.5), py = Math.round(cy + Math.sin(a) * d * h * 0.5), s = 1 + Math.floor(r() * 3);
    tg.fillStyle = 'rgba(0,0,0,0.4)'; tg.fillRect(px + 1, py + 1, s + 1, s);
    tg.fillStyle = ['#7d7a71', '#5b5850', '#949086', '#6b5440', '#8f8c84'][Math.floor(r() * 5)];
    tg.fillRect(px, py, s + 1, s);
    tg.fillStyle = 'rgba(255,255,255,0.18)'; tg.fillRect(px, py, s + 1, 1);
  }
  // A few twisted girders.
  tg.strokeStyle = 'rgba(60,50,40,0.8)'; tg.lineWidth = 1;
  for (let i = 0; i < Math.max(2, w / 24); i++) {
    const sx = x + 6 + r() * (w - 12), sy = y + 6 + r() * (h - 12);
    tg.beginPath(); tg.moveTo(sx, sy); tg.lineTo(sx + (r() - 0.5) * 14, sy + (r() - 0.5) * 8); tg.stroke();
  }
}

// ---------------------------------------------------------------------------
// Weather (looks only: it changes nothing in the battle, so single player and online play the same)
// ---------------------------------------------------------------------------
// A map with `weather` in MAPS ({ kind: 'rain' | 'snow', chance }) rolls once per battle, from the battle's seed, so
// both phones of an online battle get the same. It comes and goes in spells, light to heavy (weatherLevel).
function rollWeather(mapId, seed) {
  const w = MAPS[validMap(mapId)].weather;
  if (!w) return null;
  const r = rng(Math.imul((seed | 0) ^ 0x3c6ef372, 0x85ebca6b) ^ 0x1b873593); r(); r();
  return r() < w.chance ? { kind: w.kind, seed: (r() * 1e9) | 0 } : null;
}
// How hard it is raining or snowing at battle time t: 0.2 (a drizzle, a few flakes) to 1, changing over a minute or two.
function weatherLevel(w, t) {
  if (w.lvl !== undefined) return w.lvl;   // (look test: a storm's stand-in weather, lookstorm.js)
  const h = (i) => { let x = Math.imul(i, 374761393) ^ Math.imul(w.seed, 668265263); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const f = t / 70, i = Math.floor(f), u = f - i, s = u * u * (3 - 2 * u);
  return 0.2 + 0.8 * (h(i) + (h(i + 1) - h(i)) * s);
}
// The trees, drawn live over the ground (they are not painted into it): each sways with the wind (windNow in
// world.js), harder in rain or snow, and a gust runs across the woods downwind. A tree caught in an explosion
// burns (G.treeFire, world.js treeFires) and is left a burnt tree. g: the view, already translated to the world;
// draws the trees whose base is between y0 and y1 and x0 and x1. Looks only.
const TREE_BURN = 9;   // seconds a tree burns before it is a bare, burnt tree
// How fiercely a tree burns at p (0 to 1 of TREE_BURN): it is ablaze within a second or so, roars, and dies down over the last third.
function treeHeat(p) { const a = p * TREE_BURN; return Math.max(0, Math.min(1, a / 1.2, (TREE_BURN - a) / 3)); }
// A tree's shape in flame: each of its pixels yellow, orange or red, with gaps, in TREE_FLAME_FRAMES pictures whose
// pattern rises up the tree from one to the next. Made once per tree picture.
const TREE_FLAME_FRAMES = 4, treeFlameCache = new WeakMap();
function treeFlames(spr) {
  let fr = treeFlameCache.get(spr);
  if (fr) return fr;
  const W = spr.img.width, H = spr.img.height, src = spr.img.getContext('2d').getImageData(0, 0, W, H).data;
  const hsh = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; };
  fr = [];
  for (let k = 0; k < TREE_FLAME_FRAMES; k++) {
    const c = mkCanvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (src[i + 3] < 100) continue;
      // Tongues: columns of flame that move up a few pixels each frame, brightest low down and at their cores.
      const n = hsh(x, (y + k * 3) >> 1) * 0.6 + hsh(x >> 1, (y + k * 3) >> 2) * 0.4, up = y / H;
      if (n < 0.3 + 0.3 * (1 - up)) continue;   // gaps, more of them near the top
      const v = n * 0.9 + up * 0.3 - 0.1;
      const col = v > 0.95 ? [255, 244, 190] : v > 0.78 ? [255, 214, 90] : v > 0.58 ? [255, 150, 40] : v > 0.4 ? [236, 88, 24] : [170, 40, 16];
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 235;
    }
    g.putImageData(im, 0, 0);
    fr.push(c);
  }
  treeFlameCache.set(spr, fr);
  return fr;
}
// Trees (iso view): treesInView draws the shadows of the trees in the world box and returns the trees, which ui.js sorts
// in with the units and draws one at a time with drawTree, so a tank in front of a wood is in front of it.
let treeFrame = null;   // what every tree drawn this frame shares (wind, gusts, the camera's transform)
function treesInView(g, x0, y0, x1, y1, keep, noShadow) {   // keep(x, y): whether a tree shows on the screen; noShadow: the caller draws them (isoTreeBlocks)
  const T = G.ground && G.ground.trees, out = [];
  let lo = 0, hi = T ? T.length : 0;   // the first tree at y0 or below (they are sorted by y)
  while (lo < hi) { const m = (lo + hi) >> 1; if (T[m].y < y0) lo = m + 1; else hi = m; }
  const fire = G.treeFire || null, t = G.t, w = windNow(), ws = Math.hypot(w.x, w.y) || 1;
  const storm = G.weather ? weatherLevel(G.weather, t) : 0, force = ws / WIND * (1 + 1.6 * storm);
  // The lean is across the screen: the part of the wind that blows left or right as the camera sees it.
  const sx = toView(w.x, w.y)[0], lean = sx / WIND * 0.045 * (1 + storm), ux = w.x / ws, uy = w.y / ws;
  treeFrame = { t, force, lean, ux, uy, tf: g.getTransform() };
  if (!T || !T.length) return out;   // (treeFrame is still set: the woods past the map's edge use it)
  for (let i = lo; i < T.length && T[i].y < y1; i++) {
    const tr = T[i];
    if (tr.x < x0 || tr.x > x1 || (keep && !keep(tr.x, tr.y))) continue;
    const f = fire && fire[i] !== undefined ? fire[i] : null, p = f === null ? 0 : Math.max(0, Math.min(1, (t - f) / TREE_BURN));
    out.push({ kind: 'tree', x: tr.x, y: tr.y, tr, p, i });
  }
  if (!noShadow) treeShadows(g, out);   // shadows first (they stay put)
  return out;
}
function drawTree(g, e) {
  const { tr, p, i } = e, F = treeFrame, t = F.t, tf = F.tf;
  // The lean: a steady bend downwind, a gust rolling across the woods with the wind, and a little flutter.
  const ph = (i * 2.399) % 6.283, along = (tr.x * F.ux + tr.y * F.uy) * 0.025;
  const sway = F.lean + F.force * (0.045 * Math.sin(t * 0.8 - along + ph * 0.3) + 0.01 * Math.sin(t * 2 + ph));
  const stiff = (tr.pine ? 0.7 : 1) * (1 - 0.65 * p), c = -sway * stiff;   // burnt trees hardly move
  // A shear on the screen about the tree's foot: the top moves, the foot stays. Drawn with the canvas's own drawImage,
  // so the shear is kept (uprightCtx would set it aside).
  const fx = Math.round(tf.a * tr.x + tf.c * tr.y + tf.e), fy = Math.round(tf.b * tr.x + tf.d * tr.y + tf.f - gLift(tr.x, tr.y));   // (on the raised ground: look.js)
  // A standing tree in the WebGL list: its sheared quad straight in (gl.js _shear), the transform untouched.
  if (p === 0 && g._shear && g.globalAlpha === 1 && g._shear(tr.s.img, c, fy, fx + Math.round(tr.s.ox), fy + Math.round(tr.s.oy))) return;
  if (p === 1 && g._shear && g.globalAlpha === 1 && g._shear(tr.burnt.img, c, fy, fx + Math.round(tr.burnt.ox), fy + Math.round(tr.burnt.oy))) return;   // (burnt: its burnt picture alone, alpha 1)
  const draw = (img, ox, oy, dy) => (g._rawDraw || CanvasRenderingContext2D.prototype.drawImage).call(g, img, fx + Math.round(ox), fy + Math.round(oy) + (dy || 0));   // (_rawDraw: gl.js's recorder)
  // (No save() / restore(): thousands of trees show zoomed out on a big screen. What is changed is put back below.)
  g.setTransform(1, 0, c, 1, -c * fy, 0);
  if (p < 1) { g.globalAlpha = 1 - p * p; draw(tr.s.img, tr.s.ox, tr.s.oy); }
  if (p > 0) { g.globalAlpha = Math.min(1, p * 1.6); draw(tr.burnt.img, tr.burnt.ox, tr.burnt.oy); }
  if (p > 0 && p < 1) {   // engulfed: the tree's own shape in flickering flame, then a glow round it
    const heat = treeHeat(p), src = p < 0.5 ? tr.s : tr.burnt, fr = treeFlames(src)[Math.floor(t * 12 + ph * 3) % TREE_FLAME_FRAMES];
    g.globalAlpha = 0.95 * heat;
    draw(fr, src.ox, src.oy);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.18 * heat; draw(fr, src.ox, src.oy, -1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.12 * heat * (0.8 + 0.2 * Math.sin(t * 13 + ph)); g.fillStyle = '#ff6a18';
    const fs = g.fillStyle;
    g.beginPath(); g.ellipse(fx, fy - 14, 14, 15, 0, 0, 7); g.fill();
    g.fillStyle = fs; g.globalCompositeOperation = 'source-over';
  }
  g.globalAlpha = 1; g.setTransform(tf);
}
// Far views (many trees on screen, as on a big PC screen zoomed out): still trees are drawn from cached blocks of the view
// plane instead of one at a time. Each TREE_BLOCK px square of the view plane holds the shadows, then the trees (living
// or burnt, upright, without the sway) of every tree whose foot is in it, back to front, drawn with the game's own code
// (the shadow the way treesInView draws it, the tree with drawTree), so a block looks as the trees would standing still.
// Blocks are drawn before the units (so a unit passing behind a tree shows in front of it: only in far views). A
// burning tree stays out of its block and is drawn one by one as before; a block is redrawn when one of its trees catches
// fire or burns out. Blocks are made for up to TREE_BLOCK_MS a frame (at least TREE_BLOCK_BUILD); the trees of one not
// made yet are drawn one by one. A block takes about a millisecond: with only three a frame, a jump across the map (a
// minimap tap) drew 2,000 to 3,500 trees one by one, with their shadows, for a dozen frames (match ea39d315: frames of
// 70 to 100 ms in big fights on a PC). Blocks unused for TREE_BLOCK_KEEP ms are dropped, and beyond twice the blocks a
// screen shows (at least 24) the least recently used, so a look elsewhere and back finds them still made.
// The view plane is the same at every zoom (ui.js draws it at zoom 1, then scales).
const TREE_BLOCK = 512, TREE_BLOCK_PAD = 64, TREE_FAR_N = 700, TREE_NEAR_N = 550, TREE_BLOCK_BUILD = 3, TREE_BLOCK_MS = 5, TREE_BLOCK_KEEP = 30000;
let treeBlocks = null, treeFar = false;   // { trees, rim, map: key -> { idx: [[list, i]], c, sig, used } }
function treeKey(x, y) { const [X, Y] = toView(x, y); return Math.floor(Y / TREE_BLOCK) * 65536 + Math.floor(X / TREE_BLOCK) + 32768; }
// The shadows of a list of trees (from treesInView / rimInView), the living tree's fading as it burns.
function treeShadows(g, list) {
  if (DIAG.flags.noshadow) return;
  const A = typeof V11_TONE !== 'undefined' && V11_TONE ? 0.6 : 0.45;   // (V11 Phase 3, Copper Bluffs: darker cast shadows)
  for (const { tr, p } of list) onHill(g, tr.x, tr.y, () => {   // (on the raised ground: look.js)
    if (p < 1) { g.globalAlpha = A * (1 - p); g.drawImage(tr.s.sh, Math.round(tr.x + tr.s.sox), Math.round(tr.y + tr.s.soy)); }
    if (p > 0) { g.globalAlpha = A * p; g.drawImage(tr.burnt.sh, Math.round(tr.x + tr.burnt.sox), Math.round(tr.y + tr.burnt.soy)); }
  });
  g.globalAlpha = 1;
}
// list: the trees on screen (treesInView, rimInView). Draws the shadows of the trees it does not hand back; returns the
// trees still to be drawn one by one (sorted in with the units). g is the view canvas in its world transform; (vx, vy)
// its top left on the view plane.
function isoTreeBlocks(g, list, rim, vx, vy, VW, VH) {
  const n = list.length;
  treeFar = treeFar ? n > TREE_NEAR_N : n > TREE_FAR_N;
  const T = G.ground && G.ground.trees;
  if (T && LOOK.hills && G.hgt) {   // (raised ground, look.js: trees one by one, so hills can hide them; their shadows from cached blocks when many)
    dropTreeBlocks();
    shadowFar = shadowFar ? n > SHADOW_NEAR_N : n > SHADOW_FAR_N;
    if (shadowFar) shadowBlocks(g, list, rim, vx, vy, VW, VH); else { treeShadows(g, list); dropShadowBlocks(); }
    return list;
  }
  dropShadowBlocks();
  if (!treeFar || !T) { treeShadows(g, list); dropTreeBlocks(); return list; }
  if (!treeBlocks || treeBlocks.trees !== T || treeBlocks.rim !== rim) {
    const map = new Map(), add = (src, tr, i, k) => { let b = map.get(k); if (!b) map.set(k, b = { idx: [], c: null, sig: -1, used: 0 }); b.idx.push([src, i]); };
    T.forEach((tr, i) => add(T, tr, i, treeKey(tr.x, tr.y)));
    (rim || []).forEach((tr, i) => add(rim, tr, i, treeKey(tr.x, tr.y)));
    for (const b of map.values()) b.idx.sort((a, b2) => { const ta = a[0][a[1]], tb = b2[0][b2[1]]; return viewDepth(ta.x, ta.y) - viewDepth(tb.x, tb.y); });
    treeBlocks = { trees: T, rim, map };
  }
  const fire = G.treeFire || null, t = G.t, now = performance.now();
  const state = (src, i) => { if (src !== T || !fire || fire[i] === undefined) return 0; return t - fire[i] >= TREE_BURN ? 2 : 1; };
  let built = 0, shown = 0;
  const ready = new Set(), m = g.getTransform(), t0 = performance.now();
  const bx0 = Math.floor((vx - TREE_BLOCK_PAD) / TREE_BLOCK), bx1 = Math.floor((vx + VW + TREE_BLOCK_PAD) / TREE_BLOCK);
  const by0 = Math.floor((vy - TREE_BLOCK_PAD) / TREE_BLOCK), by1 = Math.floor((vy + VH + TREE_BLOCK_PAD * 3) / TREE_BLOCK);
  const order = [];
  for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
    const key = by * 65536 + bx + 32768, b = treeBlocks.map.get(key);
    if (!b) continue;
    let sig = 0;
    if (fire) for (const [src, i] of b.idx) sig = (sig * 3 + state(src, i)) % 1000000007;
    if (!b.c || sig !== b.sig) {
      if (built >= TREE_BLOCK_BUILD && performance.now() - t0 > TREE_BLOCK_MS) continue;   // not made yet: its trees are drawn one by one this frame
      built++;
      b.sig = sig;
      const S = TREE_BLOCK + 2 * TREE_BLOCK_PAD;
      if (!b.c) b.c = mkCanvas(S, S);
      const c = uprightCtx(b.c.getContext('2d')), ox = bx * TREE_BLOCK - TREE_BLOCK_PAD, oy = by * TREE_BLOCK - TREE_BLOCK_PAD;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S);
      c.setTransform(VIEW.c, VIEW.s * VIEW.F, -VIEW.s, VIEW.c * VIEW.F, -ox, -oy);   // world -> this block (as ui.js toWorld)
      c.upright = false; c.imageSmoothingEnabled = false;
      const still = b.idx.filter(([src, i]) => state(src, i) !== 1).map(([src, i]) => ({ tr: src[i], p: state(src, i) === 2 ? 1 : 0, i: src === T ? i : 90000 + i }));
      treeShadows(c, still);
      const keep = treeFrame;
      treeFrame = { t, force: 0, lean: 0, ux: 1, uy: 0, tf: c.getTransform() };   // standing still
      for (const e of still) drawTree(c, e);
      treeFrame = keep;
      b.c._ver = (b.c._ver || 0) + 1;   // (WebGL: upload the picture again when a block is redrawn, as when a tree has burnt)
    }
    b.used = now; ready.add(key); order.push(b, bx, by);
  }
  shown = (bx1 - bx0 + 1) * (by1 - by0 + 1);
  g.setTransform(1, 0, 0, 1, -vx, -vy);   // view plane
  for (let k = 0; k < order.length; k += 3) (g._rawDraw || CanvasRenderingContext2D.prototype.drawImage).call(g, order[k].c, order[k + 1] * TREE_BLOCK - TREE_BLOCK_PAD, order[k + 2] * TREE_BLOCK - TREE_BLOCK_PAD);
  g.setTransform(m);
  // The rest: burning trees, and trees of blocks not made yet.
  const rest = list.filter((e) => e.p > 0 && e.p < 1 || !ready.has(treeKey(e.x, e.y)));
  treeShadows(g, rest);
  dropTreeBlocks(Math.max(24, shown * 2));
  return rest;
}
// V7 Phase 2 undergrowth (G.ground.low: shrubs and tufts, art.js groundPainter lowA; Copper Bluffs only): drawn after the
// ground and before anything that stands (trees, units, wrecks are drawn over it), in the pieces' own colours (not through
// the ground shader, which keeps only the light of what is painted into the grass), with a soft contact shadow under each
// shrub. Never in the units' list, so it can not hide one; never in pathfinding. Near: one by one (crisp in HD frames);
// far (more than LOW_FAR_N on screen): from cached blocks of the view plane, like the trees' (TREE_BLOCK px, at 1x).
const LOW_FAR_N = 900, LOW_NEAR_N = 700;
let lowBlk = null, lowFar = false, lowShadow = null;
function lowVegReset() { lowBlk = null; }
function lowShadowPic() {   // a soft dark ellipse, 2:1 as the ground is seen (32 x 16 view px at 1, drawn smaller)
  if (lowShadow) return lowShadow;
  const c = mkCanvas(64, 32), g = c.getContext('2d'), gr = g.createRadialGradient(32, 16, 0, 32, 16, 30);
  gr.addColorStop(0, 'rgba(10,16,4,0.55)'); gr.addColorStop(0.6, 'rgba(10,16,4,0.3)'); gr.addColorStop(1, 'rgba(10,16,4,0)');
  g.setTransform(1, 0, 0, 0.5, 0, 8); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (lowShadow = c);
}
function lowPiece(g, p, X, Y) {   // (X, Y: the piece's foot in g's pixels, which are view px)
  if (p.kind === 'shade') { const sh = lowShadowPic(), sw = p.w; g.drawImage(sh, X - sw * 0.5, Y - sw * 0.22, sw, sw * 0.45); if (p.c) { const s2 = sw * 0.62; g.drawImage(sh, X - s2 * 0.48, Y - s2 * 0.16, s2, s2 * 0.34); } return; }   // (Phase 3: a darker, tighter core where the rock meets the ground)   // (V9: the contact shade under an upright rock)
  if (p.kind === 'stone') { const s = tpackV9Sprite(p.i, p.sc); if (!s) return; const w = s.img.width / (s.img._k || 1), sh = lowShadowPic(); g.drawImage(sh, X - w * 0.45, Y - w * 0.16, w * 0.9, w * 0.38); g.drawImage(s.img, Math.round(X + s.ox), Math.round(Y + s.oy), w, s.img.height / (s.img._k || 1)); return; }   // (V9: a small flat stone cluster, a faint contact shade)
  if (typeof V7ART === 'undefined' || !V7ART) return;
  const s = tpackV7ArtSprite(p.i, p.sc);
  if (!s.v7done) return;
  const w = s.img.width / (s.img._k || 1);
  if (p.kind === 'bush') { const sh = lowShadowPic(), sw = w * 0.95; g.drawImage(sh, X - sw * 0.42, Y - sw * 0.2, sw, sw * 0.5); }
  g.drawImage(s.img, Math.round(X + s.ox), Math.round(Y + s.oy), w, s.img.height / (s.img._k || 1));
}
function lowVegDraw(g, x0, y0, x1, y1, keep, vx, vy, VW, VH) {
  const L = G.ground && G.ground.low;
  if (!L || !L.length || (typeof V7ART === 'undefined' || !V7ART) && (typeof V9ART === 'undefined' || !V9ART)) return;
  let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].y < y0) lo = m + 1; else hi = m; }
  const tf = g.getTransform(), raw = g._rawDraw || CanvasRenderingContext2D.prototype.drawImage, list = [];
  for (let i = lo; i < L.length && L[i].y < y1; i++) { const p = L[i]; if (p.x >= x0 && p.x <= x1 && keep(p.x, p.y)) list.push(p); }
  lowFar = lowFar ? list.length > LOW_NEAR_N : list.length > LOW_FAR_N;
  const drawOne = (p) => { const X = tf.a * p.x + tf.c * p.y + tf.e, Y = tf.b * p.x + tf.d * p.y + tf.f - gLift(p.x, p.y); lowPiece({ drawImage: (img, ...a) => raw.call(g, img, ...a) }, p, X, Y); };
  if (!lowFar) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const p of list) drawOne(p);
    g.setTransform(tf); return;
  }
  if (!lowBlk || lowBlk.low !== L) {
    const map = new Map();
    for (const p of L) { const k = liftKey(p.x, p.y); let b = map.get(k); if (!b) map.set(k, b = { idx: [], c: null, used: 0 }); b.idx.push(p); }
    lowBlk = { low: L, map };
  }
  const now = performance.now(), t0 = now, ready = new Set(), order = [];
  const bx0 = Math.floor((vx - TREE_BLOCK_PAD) / TREE_BLOCK), bx1 = Math.floor((vx + VW + TREE_BLOCK_PAD) / TREE_BLOCK);
  const by0 = Math.floor((vy - TREE_BLOCK_PAD) / TREE_BLOCK), by1 = Math.floor((vy + VH + TREE_BLOCK_PAD * 3) / TREE_BLOCK);
  let built = 0;
  for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
    const key = by * 65536 + bx + 32768, b = lowBlk.map.get(key);
    if (!b) continue;
    if (!b.c) {
      if (built >= TREE_BLOCK_BUILD && performance.now() - t0 > TREE_BLOCK_MS) continue;   // not made yet: its pieces one by one this frame
      built++;
      const S = TREE_BLOCK + 2 * TREE_BLOCK_PAD, ox = bx * TREE_BLOCK - TREE_BLOCK_PAD, oy = by * TREE_BLOCK - TREE_BLOCK_PAD;
      b.c = mkCanvas(S, S);
      const c = b.c.getContext('2d'); c.imageSmoothingEnabled = true;
      for (const p of b.idx) { const [X, Y] = toView(p.x, p.y); lowPiece(c, p, X - ox, Y - oy - gLift(p.x, p.y, true)); }
      b.c._ver = 1;
    }
    b.used = now; ready.add(key); order.push(b, bx, by);
  }
  g.setTransform(1, 0, 0, 1, -vx, -vy);
  for (let k = 0; k < order.length; k += 3) raw.call(g, order[k].c, order[k + 1] * TREE_BLOCK - TREE_BLOCK_PAD, order[k + 2] * TREE_BLOCK - TREE_BLOCK_PAD);
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const p of list) if (!ready.has(liftKey(p.x, p.y))) drawOne(p);
  g.setTransform(tf);
  const made = []; for (const b of lowBlk.map.values()) if (b.c) { if (now - b.used > TREE_BLOCK_KEEP) b.c = null; else made.push(b); }
  const most = Math.max(24, (bx1 - bx0 + 1) * (by1 - by0 + 1) * 2);
  if (made.length > most) { made.sort((a, b) => a.used - b.used); for (let i = 0; i < made.length - most; i++) made[i].c = null; }
}
// Tree shadows on raised ground (look.js hills), where the trees themselves are drawn one by one: the shadows of standing
// and burnt trees drawn once into blocks of the view plane and kept, like isoTreeBlocks's blocks (owner's co-op 24a2bd9e,
// Heron Fen on an iPad: 800 trees in a wide view, 11 ms a frame in shadows drawn one by one). The same picture: a shadow lies
// on the ground under everything sorted after it, and drawing them all into a block first blends the same (source-over).
// Burning trees (fading from one shadow to the other) and blocks not made yet this frame are drawn one by one.
const SHADOW_FAR_N = 260, SHADOW_NEAR_N = 200;
let shadowBlk = null, shadowFar = false;   // { trees, rim, hg, map: key -> { idx, c, sig, used } }
// The block a tree's shadow goes in: by where it shows on the raised ground (lifted up to ~75 view px), so it stays inside.
function liftKey(x, y) { const [X, Y] = toView(x, y), L = gLift(x, y, true); return Math.floor((Y - L) / TREE_BLOCK) * 65536 + Math.floor(X / TREE_BLOCK) + 32768; }
function shadowBlocks(g, list, rim, vx, vy, VW, VH) {
  if (DIAG.flags.noshadow) return;
  const T = G.ground.trees;
  if (!shadowBlk || shadowBlk.trees !== T || shadowBlk.rim !== rim || shadowBlk.hg !== G.hgt) {
    const map = new Map(), add = (src, i, k) => { let b = map.get(k); if (!b) map.set(k, b = { idx: [], c: null, sig: -1, used: 0 }); b.idx.push([src, i]); };
    T.forEach((tr, i) => add(T, i, liftKey(tr.x, tr.y)));
    (rim || []).forEach((tr, i) => add(rim, i, liftKey(tr.x, tr.y)));
    shadowBlk = { trees: T, rim, hg: G.hgt, map };
  }
  const fire = G.treeFire || null, t = G.t, now = performance.now();
  const state = (src, i) => { if (src !== T || !fire || fire[i] === undefined) return 0; return t - fire[i] >= TREE_BURN ? 2 : 1; };
  let built = 0;
  const ready = new Set(), m = g.getTransform(), t0 = performance.now();
  const bx0 = Math.floor((vx - TREE_BLOCK_PAD) / TREE_BLOCK), bx1 = Math.floor((vx + VW + TREE_BLOCK_PAD) / TREE_BLOCK);
  const by0 = Math.floor((vy - TREE_BLOCK_PAD) / TREE_BLOCK), by1 = Math.floor((vy + VH + TREE_BLOCK_PAD * 3) / TREE_BLOCK);
  const order = [];
  for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
    const key = by * 65536 + bx + 32768, b = shadowBlk.map.get(key);
    if (!b) continue;
    let sig = 0;
    if (fire) for (const [src, i] of b.idx) sig = (sig * 3 + state(src, i)) % 1000000007;
    if (!b.c || sig !== b.sig) {
      if (built >= TREE_BLOCK_BUILD && performance.now() - t0 > TREE_BLOCK_MS) continue;   // not made yet: drawn one by one this frame
      built++;
      b.sig = sig;
      const S = TREE_BLOCK + 2 * TREE_BLOCK_PAD;
      if (!b.c) { b.c = mkCanvas(S, S); b.c._shade = true; }
      const c = uprightCtx(b.c.getContext('2d')), ox = bx * TREE_BLOCK - TREE_BLOCK_PAD, oy = by * TREE_BLOCK - TREE_BLOCK_PAD;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S);
      c.setTransform(VIEW.c, VIEW.s * VIEW.F, -VIEW.s, VIEW.c * VIEW.F, -ox, -oy);   // world -> this block (as ui.js toWorld)
      c.upright = false; c.imageSmoothingEnabled = false;
      treeShadows(c, b.idx.filter(([src, i]) => state(src, i) !== 1).map(([src, i]) => ({ tr: src[i], p: state(src, i) === 2 ? 1 : 0 })));
      b.c._ver = (b.c._ver || 0) + 1;
    }
    b.used = now; ready.add(key); order.push(b, bx, by);
  }
  g.setTransform(1, 0, 0, 1, -vx, -vy);   // view plane
  for (let k = 0; k < order.length; k += 3) (g._rawDraw || CanvasRenderingContext2D.prototype.drawImage).call(g, order[k].c, order[k + 1] * TREE_BLOCK - TREE_BLOCK_PAD, order[k + 2] * TREE_BLOCK - TREE_BLOCK_PAD);
  g.setTransform(m);
  treeShadows(g, list.filter((e) => e.p > 0 && e.p < 1 || !ready.has(liftKey(e.x, e.y))));
  dropShadowBlocks(Math.max(24, (bx1 - bx0 + 1) * (by1 - by0 + 1) * 2));
}
function dropShadowBlocks(most = Infinity) {
  if (!shadowBlk) return;
  const now = performance.now(), made = [];
  for (const b of shadowBlk.map.values()) if (b.c) { if (now - b.used > TREE_BLOCK_KEEP) b.c = null; else made.push(b); }
  if (made.length > most) { made.sort((a, b) => a.used - b.used); for (let i = 0; i < made.length - most; i++) made[i].c = null; }
}
function dropTreeBlocks(most = Infinity) {   // blocks no far view has used for TREE_BLOCK_KEEP, and the oldest beyond `most`
  if (!treeBlocks) return;
  const now = performance.now(), made = [];
  for (const b of treeBlocks.map.values()) if (b.c) { if (now - b.used > TREE_BLOCK_KEEP) b.c = null; else made.push(b); }
  if (made.length > most) { made.sort((a, b) => a.used - b.used); for (let i = 0; i < made.length - most; i++) made[i].c = null; }
}
// Lightning in rain: now and then, more often the heavier it rains (none in a drizzle), the sky flashes and thunder
// follows a moment later. When it strikes is worked out from the weather's seed and the battle clock, so every phone of
// an online battle flashes at the same moment. About a third of strikes also come down as a bolt somewhere on the map
// and set it alight (world.js lightningStrikes; drawn as the 'bolt' effect). Players who ask for less motion get no flash.
const calmFlash = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIGHTNING_RATE = 0.05;   // strikes a second in the heaviest rain (about one every 20 s)
function lightningAt(w, slot) {   // [strike time within the second, or -1; and two numbers for its look]
  if (typeof G !== 'undefined' && G && MAPS[validMap(G.mapId)].lightning === false) return null;   // (a map whose rain brings none: Heron Fen)
  let h = Math.imul((w.seed | 0) ^ 0x5bd1e995, 0x27d4eb2d) + Math.imul(slot, 0x165667b1);
  const r = rng(h ^ (h >>> 15)); r();
  const L = weatherLevel(w, slot), p = L < 0.45 ? 0 : LIGHTNING_RATE * (L - 0.45) / 0.55;
  return r() < p ? [r(), r(), r(), r()] : null;   // when in the second, two for the flash and thunder, one for whether a bolt lands (world.js)
}
function lightning(g, w, t, k, paused) {
  const F = weatherFx, W = g.canvas.width, H = g.canvas.height;   // (k: screen pixels a world pixel)
  if (!paused && F.lt !== undefined && t > F.lt && t - F.lt < 2) {
    for (let s = Math.floor(F.lt); s <= Math.floor(t); s++) {
      const hit = lightningAt(w, s);
      if (!hit || s + hit[0] <= F.lt || s + hit[0] > t) continue;
      F.bolt = { born: performance.now() };
      if (typeof Sound !== 'undefined') setTimeout(() => Sound.play('thunder', 0.55 + 0.45 * hit[2], hit[1] * 1.2 - 0.6, 0), 250 + hit[1] * 1600);
    }
  }
  F.lt = t;
  const B = F.bolt;
  if (!B) return;
  const age = (performance.now() - B.born) / 1000;
  if (age > 0.6) { F.bolt = null; return; }
  // The flash: bright at once, a second flicker, then gone.
  const flash = age < 0.08 ? 1 : age < 0.14 ? 0.25 : age < 0.22 ? 0.8 : Math.max(0, 0.8 * (1 - (age - 0.22) / 0.38));
  if (!calmFlash) { g.fillStyle = `rgba(226,232,255,${(0.32 * flash).toFixed(3)})`; g.fillRect(0, 0, W, H); }
}
// Draws the weather over the battle on the screen canvas g: the view's top left at world (vx, vy), vw x vh world
// pixels, k screen pixels a world pixel. Drops and flakes live in the world (they stay put as the camera moves) and
// wrap round the view.
const weatherFx = { parts: [], splash: [], last: 0, kind: null };
// Day and night (maps with `daynight`, looks only): a day of DAY_LEN seconds of battle clock, so every phone has the same
// hour. A battle starts in the morning; dusk comes after about 5 minutes, the night lasts about 5, then dawn.
const DAY_LEN = 720, DAY_START = 0.3;   // DAY_START: the hour a battle begins, as a share of the day (0 midnight, 0.5 noon)
// The hour at battle time t, as a share of the day; on a map with `clock` (Heron Fen's night) it stands still.
function dayPhase(t) {
  const M = typeof G !== 'undefined' && G && MAPS[validMap(G.mapId)];
  return M && M.clock !== undefined ? M.clock : (t / DAY_LEN + DAY_START) % 1;
}
function dayNight(t) {
  if (!G || !MAPS[validMap(G.mapId)].daynight) return { night: 0, warm: 0 };
  const p = dayPhase(t), sun = Math.sin((p - 0.25) * Math.PI * 2);   // 1 at noon, -1 at midnight
  return { night: Math.max(0, Math.min(1, (0.12 - sun) / 0.42)), warm: Math.max(0, 1 - Math.abs(sun - 0.02) / 0.3) };
}
const nightLevel = () => dayNight(G ? G.t : 0).night;
// Darkness over the view, with holes where there is light, then the lights' warm glow on top. Dusk and dawn tint it amber.
let nightCv = null, lightPic = null;
const NIGHT_RES = 0.5;   // the night layer's size as a share of the screen's (see drawNight)
function nightLightPic() {   // a light's soft hole in the darkness (also gl.js's light pass)
  if (!lightPic) {
    lightPic = mkCanvas(64, 64);
    const c = lightPic.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  }
  return lightPic;
}
function drawNight(g, vx, vy, vw, vh, k, t, vis) {
  const { night, warm } = dayNight(t);
  const W = g.canvas.width, H = g.canvas.height;
  if (warm > 0.01) {
    g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(255,170,110,${(0.32 * warm).toFixed(3)})`; g.fillRect(0, 0, W, H); g.restore();
  }
  if (night < 0.01) return;
  nightLightPic();
  // The darkness is soft shade and blurred pools of light, so it is drawn at NIGHT_RES of the screen and stretched up
  // smoothly: on a 3x phone the full-size layer cost about 8 ms of GPU time a frame (match 3c189abc: 60 to about 43 fps at night).
  const nW = Math.max(1, Math.round(W * NIGHT_RES)), nH = Math.max(1, Math.round(H * NIGHT_RES)), nk = k * nW / W;
  if (!nightCv || nightCv.width !== nW || nightCv.height !== nH) nightCv = mkCanvas(nW, nH);
  const n = nightCv.getContext('2d'), lights = nightLights(vx, vy, vw, vh, night);
  const near = (x, y, m) => x > vx - m && y > vy - m && x < vx + vw + m && y < vy + vh + m;
  n.globalCompositeOperation = 'source-over'; n.clearRect(0, 0, nW, nH);
  drawNightRest(g, vx, vy, k, t, night, near, vis, n, nW, nH, nk, W, H, lights);
}
// drawNight's lights, as [view x, view y, radius, strength, warm] (also read by gl.js's light pass): street lamps, the
// look's pools, lit windows, structures (not defences, with the look's lamps), fires, blasts and bolts.
function nightLights(vx, vy, vw, vh, night) {
  const lights = [];
  const near = (x, y, m) => x > vx - m && y > vy - m && x < vx + vw + m && y < vy + vh + m;
  const add = (x, y, r, a, warmLight, h) => { [x, y] = toView(...liftPt(x, y, (h || 0) + gLift(x, y))); if (near(x, y, r)) lights.push([x, y, r, a, warmLight]); };   // (vx, vy: the camera on the view plane)
  // Street lamps, lit windows, buildings' own lights, fires and blasts.
  for (const p of G.props || []) if (p.k === 'lamp' && p.up) add(p.x + 4.5, p.y, 52, 1, true, 8);
  if (typeof lookNightLights === 'function') lookNightLights(add, night);   // (look.js test: lamp posts' pools, window spill, ore)
  for (const h of G.houses || []) {
    if (!h.alive || !G.seen[idx(h.cx, h.cy)]) continue;
    const fi = FORT_INFO.get(h.type);
    if (fi && fi.wins) fi.wins.forEach((w, i) => { if ((h.id * 7 + i * 3) % 5 < 3) add(h.cx * CELL + (w.face === 's' ? w.x + 2 : w.x + 1), h.cy * CELL + (w.face === 's' ? w.y + 1 : w.y + 2), 12, 0.8, true, (w.z + 2) * VK); });
  }
  for (const e of G.entities) {
    if (!e.alive || e.kind !== 'bld' || e.buildT < 1 || !(G.seen[idx(e.cx, e.cy)])) continue;
    if (typeof LOOK !== 'undefined' && LOOK.lamps && e.def.defense) continue;   // (look.js test: defences give off no light, owner)
    const x = (e.cx + e.w / 2) * CELL, y = (e.cy + e.h) * CELL - 4;
    add(x, y, 26 + e.w * 10, 0.75, true, typeof bldUp === 'function' ? bldUp(e, x, y) : 0);   // (at the structure's own lift: look.js bldUp)
  }
  for (const fx of G.effects) {
    if (fx.t < 0) continue;
    if (fx.type === 'fire') add(fx.x, fx.y, 34, 0.9, true);
    else if (fx.type === 'expl' && fx.t < fx.life) add(fx.x, fx.y, (fx.size || 8) * 5, 1 - fx.t / fx.life, true);
    else if (fx.type === 'bolt') add(fx.x, fx.y, 260, 1, false);
  }
  for (const b of G.bolts || []) add(b.x, b.y, 50, Math.min(1, b.t / 3), true);
  // Ore trucks' headlights: two pools of light on the ground ahead of the cab (the beams' lamps: navLights)
  for (const u of G.entities) {
    if (!u.alive || !u.def.harvester || u.inHouse || !(alliedSides(u.team, G.me) || viewLive()[cellOfPos(u.x, u.y)])) continue;   // (dynamic fog: live)
    const c = Math.cos(u.face), s = Math.sin(u.face);
    add(u.x + c * 17, u.y + s * 17, 16, 0.9, true); add(u.x + c * 30, u.y + s * 30, 24, 0.75, true);
  }
  return lights;
}
function drawNightRest(g, vx, vy, k, t, night, near, vis, n, nW, nH, nk, W, H, lights) {
  const NS = nightStyle(); n.fillStyle = `rgba(${NS.c},${(NS.a * night).toFixed(3)})`; n.fillRect(0, 0, nW, nH);
  n.globalCompositeOperation = 'destination-out';
  for (const [x, y, r, a] of lights) {
    const flick = 0.92 + Math.random() * 0.08;
    n.globalAlpha = Math.min(1, a * flick); n.drawImage(lightPic, (x - vx - r) * nk, (y - vy - r) * nk, r * 2 * nk, r * 2 * nk);
  }
  n.globalAlpha = 1; n.globalCompositeOperation = 'source-over';
  g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; g.drawImage(nightCv, 0, 0, W, H); g.restore();
  // The warm light itself, faintly, over what it lights.
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, y, r, a, w] of lights) {
    if (!w) continue;
    g.globalAlpha = Math.min(1, 0.12 * NS.glow * a * night); g.drawImage(lampGlowPic || lightPic, (x - vx - r * 0.6) * k, (y - vy - r * 0.6) * k, r * 1.2 * k, r * 1.2 * k);
  }
  g.restore();
  navLights(g, vx, vy, k, t, night, near, vis);
}
// Aircraft lights after dark (looks only): steady red and green at the wingtips (port and starboard), a white strobe at the
// tail that double-flashes, and a red beacon that pulses; helicopters a beacon on top and a white tail light. Drawn over
// the darkness in screen pixels; each aircraft keeps its own beat (its id).
// Wingtip (x back, half span, height), tail strobe on the fin top and the beacon on the spine, in model voxels.
// The paratrooper transports too: the C-130's straight wing (tips 24 out, level with the wing root) and the Il-76's swept,
// drooping wing (tips well back and lower), each with its fin top (the Il-76's T-tail).
const PLANE_LIGHTS = { b1: { tip: [-13.5, 17.5, 4.5], tail: [-20, 12.5], top: [-2, 7.4] }, tu22: { tip: [-11.5, 17.5, 5.5], tail: [-20, 14.5], top: [-2, 7.4] },
  c130: { tip: [1.5, 24, 8.5], tail: [-19.5, 15], top: [-6, 8] }, il76: { tip: [-8.5, 25, 6.5], tail: [-21, 16.5], top: [-6, 8.2] },
  a50: { tip: [-8.5, 25, 6.5], tail: [-21, 16.5], top: [5, 7.9] },   // the A-50's beacon is forward of its rotodome (which covers x -15 to -1)
  sr71: { tip: [-13, 11, 3.5], tail: [-21, 3.4], top: [1, 4.9] } };
function navLights(g, vx, vy, k, t, night, near, vis) {
  const pts = [];
  for (const u of G.entities) {
    if (!u.alive || (vis && !vis(u))) continue;
    if (u.def.harvester) {   // ore trucks' headlights, at the cab's front corners (harvModel: cab front x 8, lamps 5 out, 6 up)
      const c = Math.cos(u.face), s = Math.sin(u.face), a = Math.max(0, Math.min(1, 1 + s * 1.6));   // (fades out as it turns away up the screen: the cab hides them)
      for (const l of [-5, 5]) { const [x, y] = toView(...liftPt(u.x + c * 8 - s * l, u.y + s * 8 + c * l, 6 * VK + gLift(u.x, u.y))); if (near(x, y, 20)) pts.push([x, y, '255,244,210', a, 3.2]); }
      continue;
    }
    if (u.cls !== 'air') continue;
    // alt: over the raised ground too (gLift), as ui.js draws the aircraft (onHill): without it the lights stayed down at the
    // flat ground's height under a plane or helicopter over a hill, or landed on a raised Airfield (owner, 2026-11-22)
    const alt = (u.alt || 0) + gLift(u.x, u.y), c = Math.cos(u.face), s = Math.sin(u.face), heli = u.def.fly === 'heli', r = u.def.r || 9;
    const ph = (t + u.id * 0.37) % 1.3, at = (f, l, h) => { const [x, y] = toView(...liftPt(u.x + c * f - s * l, u.y + s * f + c * l, alt + h)); return [x, y]; };
    const put = (p, col, a, R) => { if (a > 0.02 && near(p[0], p[1], 20)) pts.push([p[0], p[1], col, a, R]); };
    if (heli) {
      put(at(-r * 1.5, 0, 3), '255,250,235', 0.85, 2.5);                                    // tail light
      put(at(-1, 0, 12 * VK), '255,40,30', ph < 0.45 ? 1 : 0.15, 4.5);                     // beacon over the cabin
      put(at(1, -r * 0.55, 3), '255,40,30', 0.75, 2.2); put(at(1, r * 0.55, 3), '60,255,90', 0.75, 2.2);
    } else if (u.def.type === 'bomber' || u.def.type === 'transport' || u.def.type === 'spyplane') {
      // Spots from each plane's own model (b1Model, tu22Model, c130Model, il76Model and the A-50; voxels, heights x VK).
      const al = u.faction === 'allies', P = PLANE_LIGHTS[u.def.type === 'bomber' ? (al ? 'b1' : 'tu22') : u.def.type === 'spyplane' ? (al ? 'sr71' : 'a50') : (al ? 'c130' : 'il76')];
      put(at(P.tip[0], -P.tip[1], P.tip[2] * VK), '255,40,30', 0.9, 2.6); put(at(P.tip[0], P.tip[1], P.tip[2] * VK), '60,255,90', 0.9, 2.6);
      put(at(P.tail[0], 0, P.tail[1] * VK), '255,255,255', ph < 0.06 || (ph > 0.16 && ph < 0.22) ? 1 : 0, 6);
      put(at(P.top[0], 0, P.top[1] * VK), '255,40,30', 0.5 + 0.5 * Math.sin((t + u.id) * 6.3), 3.5);
    } else {
      const span = r * (u.def.draw === 'cargo' ? 1.6 : 1.05);
      put(at(-r * 0.2, -span, 2), '255,40,30', 0.9, 2.6); put(at(-r * 0.2, span, 2), '60,255,90', 0.9, 2.6);   // port red, starboard green
      put(at(-r * 1.25, 0, 3), '255,255,255', ph < 0.06 || (ph > 0.16 && ph < 0.22) ? 1 : 0, 6);           // tail strobe: two quick flashes
      put(at(0, 0, 5), '255,40,30', 0.5 + 0.5 * Math.sin((t + u.id) * 6.3), 3.5);                          // beacon
    }
  }
  if (!pts.length) return;
  const vis2 = Math.min(1, night * 1.6);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, y, col, a, R] of pts) {
    const sx = (x - vx) * k, sy = (y - vy) * k, rr = R * k * 1.6, gr = g.createRadialGradient(sx, sy, 0, sx, sy, rr);
    gr.addColorStop(0, `rgba(${col},${(0.9 * a * vis2).toFixed(3)})`); gr.addColorStop(0.35, `rgba(${col},${(0.35 * a * vis2).toFixed(3)})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  }
  g.globalCompositeOperation = 'source-over';
  for (const [x, y, col, a] of pts) { g.fillStyle = `rgba(${col},${Math.min(1, a * vis2).toFixed(3)})`; g.fillRect((x - vx) * k - k * 0.6, (y - vy) * k - k * 0.6, k * 1.2, k * 1.2); }
  g.restore();
}
function drawWeather(g, w, vx, vy, vw, vh, k, t, paused) {
  const F = weatherFx, now = performance.now(), dt = paused ? 0 : Math.min(0.05, (now - F.last) / 1000 || 0);
  F.last = now;
  if (F.kind !== w.kind) { F.kind = w.kind; F.parts = []; F.splash = []; }
  const L = weatherLevel(w, t), rain = w.kind === 'rain';
  const area = Math.min(3, (vw * vh) / (800 * 450));
  const want = Math.round((rain ? 520 : 300) * L * area);
  const P = F.parts, rnd = Math.random;
  const wrap = (v, a, n) => a + ((((v - a) % n) + n) % n);
  if (!rain) {
    while (P.length < want) P.push({ x: vx + rnd() * vw, y: vy + rnd() * vh, s: 0.6 + rnd() * 0.8, ph: rnd() * 7 });
    if (P.length > want) P.length = want;
    g.fillStyle = `rgba(214,222,236,${(0.04 + 0.08 * L).toFixed(3)})`;   // a pale veil in snow
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  }
  if (rain) {
    // Rain as drops falling through the air onto the ground (owner, 2026-11-23: "more realistic rather than a screen filter"):
    // each drop (not the near ones) falls toward a spot on the ground (X, Y, view px) from a height h above it, blown
    // downwind as it falls, and splashes there when it lands: a crown of droplets on land, rings on water. Three layers:
    // far (thin, faint, slower), middle, and a few near ones (long, soft, fast) that streak past the camera. Each streak
    // is its motion blur: a faint tail and a brighter head. Over it a light overcast, heavier toward the far (upper) side,
    // and sheets of heavier rain sweeping across with the wind.
    if (!w.storm || w.real) lightning(g, w.real || w, t, k, paused);   // (a storm's stand-in: the battle's own lightning only)
    const W = g.canvas.width, H = g.canvas.height;
    if (!F.haze || F.haze.h !== H) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(18,26,38,1)'); gr.addColorStop(1, 'rgba(18,26,38,0.35)'); F.haze = { h: H, gr }; }
    g.save(); g.globalAlpha = 0.08 + 0.13 * L; g.fillStyle = F.haze.gr; g.fillRect(0, 0, W, H); g.restore();
    const wn = typeof windNow === 'function' ? windNow() : { x: -30, y: 0 }, slant = Math.max(-0.25, Math.min(0.25, wn.x / 220));
    if (!F.sheet) {   // soft streaky noise for the sheets of rain
      const N = 128, c = mkCanvas(N, N), x = c.getContext('2d'), img = x.createImageData(N, N), r = rng(6151), a = Array.from({ length: 64 }, r);
      const vn = (u, v) => { const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, A = a[(i & 7) + (j & 7) * 8], B = a[((i + 1) & 7) + (j & 7) * 8], C = a[(i & 7) + ((j + 1) & 7) * 8], D = a[((i + 1) & 7) + ((j + 1) & 7) * 8];
        const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv); return A + (B - A) * su + (C - A) * sv + (A - B - C + D) * su * sv; };
      for (let y = 0; y < N; y++) for (let x2 = 0; x2 < N; x2++) { const n = vn(x2 / 16, y / 16), i = (y * N + x2) * 4; img.data[i] = 200; img.data[i + 1] = 212; img.data[i + 2] = 224; img.data[i + 3] = Math.round(255 * Math.max(0, (n - 0.45) / 0.55) ** 1.5); }
      x.putImageData(img, 0, 0); F.sheet = c;
    }
    const pat = g.createPattern(F.sheet, 'repeat');
    pat.setTransform(new DOMMatrix([7 * k, 0, slant * 9 * k, 9 * k, (-vx + t * slant * 260) * k, (-vy + t * 260) * k]));
    g.save(); g.globalAlpha = 0.05 + 0.1 * L; g.fillStyle = pat; g.fillRect(0, 0, W, H); g.restore();
    const LAY = [[0.55, 520, 1, 0.2, 0.42], [0.35, 700, 1.4, 0.26, 0.6], [0.1, 1050, 2.4, 0.16, 0.34]];   // share, speed (view px/s), width, tail and head alpha
    const spawn = (p, fresh) => {
      const r0 = rnd(); p.l = r0 < LAY[0][0] ? 0 : r0 < LAY[0][0] + LAY[1][0] ? 1 : 2;
      p.X = vx - 30 + rnd() * (vw + 60); p.Y = vy + rnd() * (vh + 160); p.h = (fresh ? rnd() : 1) * (140 + rnd() * 260);
      p.lift = 0;
      if (p.l < 2 && typeof gLift === 'function' && typeof G !== 'undefined' && G) { const [wx, wy] = fromView(p.X, p.Y); p.lift = gLift(wx, wy); }
    };
    while (P.length < want) { const p = {}; spawn(p, true); P.push(p); }
    if (P.length > want) P.length = want;
    const paths = LAY.map(() => [[], []]), wet = [];   // (line ends, stroked on g itself: the WebGL recorder sees moveTo / lineTo on g, not a Path2D's)
    for (const p of P) {
      if (p.X === undefined) spawn(p, true);
      const sp = LAY[p.l][1];
      p.h -= sp * dt;
      if (p.h <= 0) {
        if (p.l < 2 && wet.length < 400) wet.push(p.X, p.Y - p.lift);
        spawn(p, false);
      }
      if (p.X < vx - 60 || p.X > vx + vw + 60) p.X = wrap(p.X, vx - 30, vw + 60);
      if (p.Y < vy - 40 || p.Y > vy + vh + 200) p.Y = wrap(p.Y, vy, vh + 160);
      const len = sp * 0.024, hx = p.X + slant * p.h, hy = p.Y - p.lift - p.h;   // the drop's head on the screen (view px)
      const sx = (hx - vx) * k, sy = (hy - vy) * k, dx = slant * len * k, dy = len * k;
      paths[p.l][0].push(sx + dx, sy - dy, sx, sy);
      paths[p.l][1].push(sx + dx * 0.35, sy - dy * 0.35, sx, sy);
    }
    const line = (q) => { g.beginPath(); for (let j = 0; j < q.length; j += 4) { g.moveTo(q[j], q[j + 1]); g.lineTo(q[j + 2], q[j + 3]); } };
    LAY.forEach(([, , wd, ta, ha], i) => {
      g.lineWidth = Math.max(1, wd * k * 0.6);
      g.strokeStyle = `rgba(178,196,214,${(ta * (0.6 + 0.4 * L)).toFixed(3)})`; line(paths[i][0]); g.stroke();
      g.strokeStyle = `rgba(214,226,238,${(ha * (0.6 + 0.4 * L)).toFixed(3)})`; line(paths[i][1]); g.stroke();
    });
    // Splashes where drops landed: on water a ring spreading, on land a crown of droplets thrown up and a tiny ring.
    for (let i = 0; i < wet.length; i += 2) {
      let water = false;
      if (typeof G !== 'undefined' && G && G.terr) { const [wx, wy] = fromView(wet[i], wet[i + 1]), cx = Math.floor(wx / CELL), cy = Math.floor(wy / CELL); water = cx >= 0 && cy >= 0 && cx < MAP && cy < MAP && G.terr[cy * MAP + cx] >= 4; }
      if (F.splash.length < 700) F.splash.push({ x: wet[i], y: wet[i + 1], t: 0, water });
    }
    const q = Math.max(1, Math.round(k));
    g.beginPath(); g.fillStyle = 'rgba(205,218,232,0.6)';
    F.splash = F.splash.filter((s) => {
      s.t += dt;
      const life = s.water ? 0.5 : 0.22;
      if (s.t > life) return false;
      const u = s.t / life, sx = (s.x - vx) * k, sy = (s.y - vy) * k;
      if (!s.water) {
        const r = (1 + u * 3) * k, up = Math.sin(u * Math.PI) * 2.6 * k;
        g.fillRect(Math.round(sx - r), Math.round(sy - up), q, q); g.fillRect(Math.round(sx + r), Math.round(sy - up), q, q); g.fillRect(Math.round(sx), Math.round(sy - up * 1.4), q, q);
      }
      const R = (s.water ? 1 + u * 6 : 0.5 + u * 2.5) * k;
      g.moveTo(sx + R, sy); g.ellipse(sx, sy, R, R * 0.5, 0, 0, Math.PI * 2);   // (on g, not a Path2D: see the drops)
      return true;
    });
    g.strokeStyle = 'rgba(200,214,228,0.32)'; g.lineWidth = Math.max(1, k * 0.5); g.stroke();
  } else {
    for (const p of P) {
      p.y += (26 + 44 * p.s) * dt; p.ph += dt * (0.8 + p.s);
      p.x += Math.sin(p.ph) * 14 * dt - 8 * dt;
      p.x = wrap(p.x, vx - 10, vw + 20); p.y = wrap(p.y, vy - 10, vh + 20);
      // Big near flakes and small far ones, each with a faint shadow so they show against snow on the ground.
      const size = Math.max(1, Math.round((p.s > 1.15 ? 2.5 : p.s > 0.85 ? 1.6 : 1) * k)), sx = Math.round((p.x - vx) * k), sy = Math.round((p.y - vy) * k);
      g.fillStyle = 'rgba(52,62,84,0.32)'; g.fillRect(sx + Math.max(1, Math.round(k * 0.7)), sy + Math.max(1, Math.round(k * 0.7)), size, size);
      g.fillStyle = p.s > 1.15 ? 'rgba(252,253,255,0.95)' : 'rgba(240,245,252,0.8)';
      g.fillRect(sx, sy, size, size);
    }
  }
}

// ---------------------------------------------------------------------------
// The ground in tiles, and the marks of battle
// ---------------------------------------------------------------------------
// One picture of the whole ground would be WORLD x WORLD pixels (twice: the ground and the layer of wrecks and
// bodies above the ore), more than iPhones allow past 170 cells and a lot of memory below that. Instead the
// ground is painted in GROUND_TILE squares, only near the screen, and the least recently seen are let go when
// there are too many. Nothing is lost: everything ever drawn onto the ground (scorch marks, craters, rubble,
// base pads, wrecks, turrets and bodies) is kept in G.marks, in order, and drawn again onto a tile painted afresh.
//
// G.tctx and G.dctx are not canvases but the two layers (the ground, and the wrecks and bodies above the ore):
// the mark functions below, given one, record the mark and draw it on the tiles there are. Given a real canvas
// they just draw. The online host sends them to guests as before (netcore.js), where they are recorded the same way.
const GROUND_TILE = 256;
const MARK_FNS = ['scorch', 'crater', 'rubble', 'bakeWreck', 'bibDecal', 'padDecal', 'bakeTurret', 'bakeRagdoll'];
const MARK_DRAW = {};
// The box (world pixels, generous) each mark can draw in, from its arguments.
const MARK_BOX = {
  scorch: ([x, y, rad]) => [x, y, rad * 1.3 + 4],
  crater: ([x, y, rad, , dig]) => [x, y, dig ? 56 : rad * 1.8 + 4],   // (a dug crater's picture: up to 84 x 1.25 px across)
  bakeWreck: ([x, y]) => [x, y, 96],
  bakeTurret: ([fx]) => [fx.x, fx.y, 48],
  bakeRagdoll: ([fx]) => [fx.P[6], fx.P[7], 48],
};
const markBox = (n, a) => {
  if (n === 'bibDecal') { const m = typeof CON_M !== 'undefined' ? CON_M + 2 : 12; return [a[0] - m, a[1] - m, a[0] + a[2] + m, a[1] + a[3] + m]; }
  if (n === 'rubble') return [a[0] - 12, a[1] - 12, a[0] + a[2] + 12, a[1] + a[3] + 12];
  if (n === 'padDecal') return [a[0] - 2, a[1] - 2, a[0] + CELL + 2, a[1] + CELL + 2];
  const [x, y, r] = MARK_BOX[n](a);
  return [x - r, y - r, x + r, y + r];
};
// What a mark keeps of its arguments: copies of the effects it draws (they go on changing or are thrown away),
// and a wreck's char pattern.
function markArgs(n, a) {
  if (n === 'bakeWreck') { a = a.slice(); while (a.length < 6) a.push(undefined); if (a[6] == null) a[6] = (Math.random() * 1e6) | 0; return a; }
  if (n === 'bakeTurret') { const f = a[0]; return [{ x: f.x, y: f.y, rot: f.rot, def: f.def, tface: f.tface, seed: f.seed }]; }
  if (n === 'bakeRagdoll') {
    const f = a[0];
    return [{ v: f.v | 0, P: Array.from(f.P), pool: f.pool ? { seed: f.pool.seed, r: f.pool.r, a: f.pool.a } : null, burnt: !!f.burnt,
      faction: f.faction, unitType: f.unitType, gun: f.gun ? { P: Array.from(f.gun.P) } : null }];
  }
  return a;
}
function drawMark(g, m) {
  const keep = drawVar, spend = spriteSpend;
  spriteSpend = -1e9;   // marks are drawn for good: always with their own sprites, never a stand-in (models.js sprite)
  // (a turret keeps its charred picture on the effect it is given: give it a copy, so none is kept in G.marks)
  try { MARK_DRAW[m[1]](g, ...(m[1] === 'bakeTurret' ? [{ ...m[2][0] }] : m[2])); } finally { drawVar = keep; spriteSpend = spend; }
}
for (const n of MARK_FNS) {
  const f = MARK_DRAW[n] = globalThis[n];
  globalThis[n] = function (tg, ...a) {
    if (!tg || !tg.layer) return f(tg, ...a);
    // A weapon's scorch and a small crater are not painted in for good any more: they lie on the ground as aftermath, age and
    // fade (aftermath.js amScar, Round 3). Kept for good as before: a crater that dug the ground (it changed its shape), the
    // scorch of a ruin or a burnt tree (the last argument), rubble, pads and aprons.
    if (typeof amScar === 'function' && amScar(n, a)) return;
    if (typeof amMarkFull === 'function' && amMarkFull(n, a)) return;   // (a dug crater's picture where the patch is full of them: the ground is still dug)
    if (typeof HEADLESS !== 'undefined' && HEADLESS) return;   // the game server draws nothing
    const args = markArgs(n, a), m = [tg.layer, n, args, ...markBox(n, args)];
    // (R2, dynamic fog: a mark made out of the player's live sight (a ruin's rubble, a dug crater's picture, a new structure's
    // foundation) waits in G.markWait until they look there: markFlush, from the shroud timer. The ground's height a crater dug
    // is the battle's own and changes at once.)
    if (typeof fogHostView === 'function' && fogHostView() && !markLive(m)) { (G.markWait || (G.markWait = [])).push(m); return; }
    G.marks.push(m);
    if (G.ground) G.ground.add(G.marks.length - 1);
  };
}
function markLive(m) {
  const L = liveSight(G.me), x0 = Math.max(0, Math.floor(m[3] / CELL)), y0 = Math.max(0, Math.floor(m[4] / CELL)), x1 = Math.min(MAP - 1, Math.floor(m[5] / CELL)), y1 = Math.min(MAP - 1, Math.floor(m[6] / CELL));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L[y * MAP + x]) return true;
  return false;
}
// The marks waiting out of sight (R2): painted once any of their ground is in the player's live sight, in the order they were made.
function markFlush() {
  if (typeof digFlush === 'function') digFlush();   // (R3: the digging out of sight, world.js G.digWait)
  const W = G.markWait;
  if (!W || !W.length || !fogHostView()) return;
  let j = 0;
  for (const m of W) { if (markLive(m)) { G.marks.push(m); if (G.ground) G.ground.add(G.marks.length - 1); } else W[j++] = m; }
  W.length = j;
}
// Ground workers: the pixels of a tile (groundPixels, about nine tenths of the cost of painting one) are worked out
// off the main thread, so scrolling or jumping across the map never stalls a frame; the main thread only puts them
// in a canvas and draws the scenery and marks on top. Made from the functions' own source (no extra file, so the
// single-file build and the offline cache are unchanged). null where there are no workers (the game server, a
// browser without them): makeGround then paints on the main thread a little at a time, as before.
let groundPool = null, groundGen = 0;
function groundWorkers() {
  if (groundPool !== null) return groundPool || null;
  groundPool = false;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || (typeof HEADLESS !== 'undefined' && HEADLESS)) return null;
  try {
    const src = ["'use strict';",
      `const CELL = ${CELL}, CLIFF_H = ${CLIFF_H}, GRASS_TILE = ${JSON.stringify(GRASS_TILE)}, GRASS_TILE_N = ${GRASS_TILE_N};`,
      `const LOOK_SOFT = ${typeof LOOK_SOFT !== 'undefined' && !!LOOK_SOFT}, HD_FINE = ${HD_FINE}, RM_GROUND = ${!!RM_GROUND};`,
      `const HILL_SHADE = ${typeof HILL_SHADE !== 'undefined' ? HILL_SHADE : 1};`,
      'let MAP = 0, WORLD = 0, NCELLS = 0;',
      ...[rng, groundPixels, cliffCells, paintCliffs, paintRuts, fordStone].map(String),
      `let px = null, gen = -1, pvBuf = null;
      onmessage = (e) => {
        const m = e.data;
        if (m.init) { gen = m.gen; MAP = m.MAP; WORLD = MAP * CELL; NCELLS = MAP * MAP; px = groundPixels(...m.args); return; }
        // (the buffer comes back from the main thread to be used again: no new 256 KB block for every tile)
        const K = m.pv ? 1 : m.K || 1, size = m.w * m.h * K * K * 4, d = m.buf && m.buf.byteLength === size ? new Uint8ClampedArray(m.buf) : pvBuf && pvBuf.byteLength === size && m.pv ? new Uint8ClampedArray(pvBuf) : new Uint8ClampedArray(size);
        if (m.pv) pvBuf = d.buffer;
        if (m.gen === gen) px.pixels(d, m.x, m.y, m.w, m.h, K);
        if (!m.pv) { postMessage({ gen: m.gen, k: m.k, w: m.w, h: m.h, d, ok: m.gen === gen }, [d.buffer]); return; }
        // A preview: the same pixels averaged down s times each way (the stand-in for a tile not painted yet).
        const s = m.pv, w2 = Math.ceil(m.w / s), h2 = Math.ceil(m.h / s), o = new Uint8ClampedArray(w2 * h2 * 4);
        for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
          let r = 0, g = 0, b = 0, c = 0;
          for (let j = y * s; j < Math.min(m.h, y * s + s); j++) for (let i = x * s; i < Math.min(m.w, x * s + s); i++) { const q = (j * m.w + i) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2]; c++; }
          const q = (y * w2 + x) * 4; o[q] = r / c; o[q + 1] = g / c; o[q + 2] = b / c; o[q + 3] = 255;
        }
        postMessage({ pv: true, gen: m.gen, k: m.k, w: w2, h: h2, d: o, ok: m.gen === gen }, [o.buffer]);
      };`].join('\n');
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    const pool = { workers: [], onTile: null, failed: false };
    for (let i = 0; i < n; i++) {
      const w = new Worker(url);
      w.job = null;
      w.onmessage = (e) => { w.job = null; if (pool.onTile) pool.onTile(e.data); };
      w.onerror = (e) => { pool.failed = true; if (typeof Report !== 'undefined' && Report.oops) Report.oops('groundWorker', e.message || e); };
      pool.workers.push(w);
    }
    groundPool = pool;
  } catch (e) { groundPool = false; }
  return groundPool || null;
}
// The ground of the battle in G: newWorld and SaveGame.load make it (after setMapSize). legacy (old saves): the
// pictures the save kept, { g, d } bitmaps, in place of painting.
// A computer with memory to spare (not a phone or tablet: no touch screen, or Chrome reporting 8 GB) keeps every
// tile it paints and paints the rest of the map in the background once the preview is done, so scrolling back and
// forth never shows a tile being repainted. A phone keeps the tiles near the view only (memory).
const GROUND_ROOMY = typeof navigator !== 'undefined' && (navigator.deviceMemory >= 8 ||
  (navigator.deviceMemory === undefined && !(navigator.maxTouchPoints > 0) && !/iPhone|iPad|iPod|Android/.test(navigator.userAgent) && (navigator.hardwareConcurrency || 0) >= 4));
// A tile that comes in on screen fades in over its stand-in for this long (ms), rather than popping in.
const GROUND_FADE = 250;

// The market is a single patch of trodden earth. Sample the street palette and
// hill lighting over a solid dirt mask, without the pack's off-track grass or
// repeated wheel ruts. The baker and live tiles use the same world coordinates.
function paintPackedSquare(g, x0, y0, w, h, K = 1) {
  const m = MAPS[validMap(G.mapId)];
  if (!m.packedSquare) return;
  const [a, b, c, d] = m.square, left = a * CELL, top = b * CELL;
  const right = (c + 1) * CELL, bottom = (d + 1) * CELL;
  const x = Math.max(left, x0), y = Math.max(top, y0);
  const W = Math.min(right, x0 + w) - x, H = Math.min(bottom, y0 + h) - y;
  if (W <= 0 || H <= 0) return;
  // Soften the steep hill's shade on the open square so the dirt meets the lanes.
  const earth = groundPixels(new Uint8Array(NCELLS).fill(1), groundSeed(G), null, null, null,
    mapTheme(G.mapId), G.hgt, null, { smooth: true, hs: 0.25 });
  // Write only the footprint. The dusty fringe and the vegetation exclusions
  // from the streets pass stay in place. putImageData uses device pixels.
  const pixels = g.createImageData(W * K, H * K);
  earth.pixels(pixels.data, x, y, W, H, K);
  g.putImageData(pixels, (x - x0) * K, (y - y0) * K);
}

// The voxel models kept for making pictures (models.js modelCache) are capped (2026-12-16). Every structure, house, damage
// stage and collapse step had its model (often 1-2 MB with its surface, voxel.js surfaceOf) kept for the whole session,
// also across battles: on an emulated iPhone, Berlin 3 v 3 with all three factions, the cache was 104 MB at 8 minutes and
// 371 MB at 24 (1,288 models, most of the JS heap), and a tester's iPhone 17 Pro Max died again and again late in that
// battle. Past MODEL_CAP the models used longest ago go (least recently asked for a picture first), down to 3/4 of it; a
// small stand-in keeps the few numbers read straight from the cache (height, chimney, fountain, part centre), and a model
// gone is built again when a picture needs it. Wrapped here, not in models.js: the baked sprites' check hashes models.js.
// Phones at 48 MB, computers at 300 MB (owner, 2026-12-17: first phones only, then "Turn on PC limits" once the rebuilds measured free of hitches).
// Computers too since 2026-12-17 (owner: "Turn on PC limits"), at 300 MB: a 45-minute Berlin 3 v 3 with HD went 785 -> 499 MB
// of heap, 137 rebuilds from minute 21 on, none over a frame (0.2 s in all); nothing on screen changes (phone-memory.js BUILDT=1).
const MODEL_CAP = (() => {   // (?modelcap=<MB> in the address: another cap for one load, 0 none, for measuring)
  const q = typeof location !== 'undefined' && /[?&]modelcap=(\d+)/.exec(location.search);
  return q ? (+q[1] ? +q[1] * 1048576 : Infinity) : (GROUND_ROOMY ? 300 : 48) * 1048576;
})();
const modelStats = { trims: 0, dropped: 0, rebuilt: 0, bytes: 0 };
const MODEL_MADE = typeof WeakSet === 'function' ? new WeakSet() : null;   // (models the cap looks after: gl.js holds only these weakly)
(() => {
  if (MODEL_CAP === Infinity || typeof model !== 'function' || typeof modelCache === 'undefined') return;
  const orig = model, BIG = { col: 1, mat: 1, surf: 1 };
  const size = (m) => (m && m.col ? m.col.byteLength + (m.mat ? m.mat.byteLength : 0) + (m.surf && m.surf.n ? m.surf.n * 100 : 0) : 0);
  const stub = (m) => { const o = { stub: true }; for (const k in m) if (!BIG[k] && typeof m[k] !== 'function' && !ArrayBuffer.isView(m[k])) o[k] = m[k]; return o; };
  let n = 0;
  function trim() {
    let tot = 0;
    for (const m of modelCache.values()) tot += size(m);
    modelStats.bytes = tot;
    if (tot <= MODEL_CAP) return;
    modelStats.trims++;
    for (const [k, m] of modelCache) {
      if (tot <= MODEL_CAP * 0.75) break;
      const sz = size(m);
      if (!sz) continue;
      modelCache.set(k, stub(m)); tot -= sz; modelStats.dropped++;
    }
    modelStats.bytes = tot;
  }
  // A battle's village houses (types 'hv:<kind>:<w>:<h>:<look>', rolled from its seed) get model keys no later
  // battle asks for again (Rivergate City: about 53 MB of new house, church and fountain models a battle, kept until the cap
  // above trimmed them). When a new battle's houses are first seen, the house models that are
  // not among them become stand-ins, as the cap would make them; a restart of the same battle keeps its own. ?modeldrop=0 off.
  let housesSeen = null; const DROP_HOUSES = !(typeof location !== 'undefined' && /[?&]modeldrop=0\b/.test(location.search));
  const DROP_HOUSE_PICS = !(typeof location !== 'undefined' && /[?&]housepics=0\b/.test(location.search));
  function dropOldHouses() {
    const keep = new Set(); for (const h of G.houses) if (h && typeof h.type === 'string') keep.add(h.type);
    for (const [k, m] of modelCache) {
      if (typeof k !== 'string' || !k.startsWith('Shv:') || !m || m.stub) continue;
      let mine = false; for (const t of keep) if (k.startsWith('S' + t)) { mine = true; break; }
      if (!mine && size(m)) { modelCache.set(k, stub(m)); modelStats.dropped++; modelStats.housesDropped = (modelStats.housesDropped || 0) + 1; }
    }
    // And their pictures (spriteCache2, spriteAny: the house, its shadow and its normal map, three canvases) and the models'
    // stand-ins: ~24 houses, ~75 canvases and ~2 MB more
    // after every City battle, for ever, under keys no later battle asks for. Baked pictures (ImageBitmaps) stay. ?housepics=0 off.
    if (!DROP_HOUSE_PICS) return;
    const mineKey = (k) => { for (const t of keep) if (k.startsWith('S' + t)) return true; return false; };
    for (const [k, v] of spriteCache2) if (typeof k === 'string' && k.startsWith('Shv:') && !mineKey(k) && v && v.img && !(typeof ImageBitmap !== 'undefined' && v.img instanceof ImageBitmap)) { spriteCache2.delete(k); modelStats.housePics = (modelStats.housePics || 0) + 1; }
    for (const [k, v] of spriteAny) if (typeof k === 'string' && k.startsWith('Shv:') && !mineKey(k) && v && v.img && !(typeof ImageBitmap !== 'undefined' && v.img instanceof ImageBitmap)) spriteAny.delete(k);
    for (const [k, m] of modelCache) if (typeof k === 'string' && k.startsWith('Shv:') && m && m.stub && !mineKey(k)) modelCache.delete(k);
  }
  model = function (key, build) {
    if (DROP_HOUSES && typeof G === 'object' && G && G.houses && G.houses !== housesSeen) { housesSeen = G.houses; dropOldHouses(); }
    const had = modelCache.get(key);
    if (had && !had.stub) { modelCache.delete(key); modelCache.set(key, had); return had; }   // (used: to the back of the line)
    if (had) { modelCache.delete(key); modelStats.rebuilt++; }
    const m = orig(key, build);
    if (MODEL_MADE && m && typeof m === 'object') MODEL_MADE.add(m);
    if (++n % 16 === 0) trim();
    return m;
  };
  window.trimModels = trim;
})();
// The pieces structures break into (models.js pieceSets: one set per type, colours and damage stage, a dozen or more
// piece models with their surfaces) were kept for good too: after the model cap, the rest of the growth on a phone (Berlin
// 3 v 3, emulated iPhone: +140 MB of the heap's +147 MB from minute 12 to 30). Phones (24 MB) and, since 2026-12-17, computers (96 MB): past
// PIECE_CAP, sets nobody has asked for in PIECE_IDLE ms go, least lately asked for first. A falling structure and a damaged
// one in view ask for theirs every frame, so a set in use is never dropped; one needed again is made again in the
// background (drawFall: the structure shudders until its pieces are ready, as for one destroyed unhurt).
const PIECE_CAP = MODEL_CAP === Infinity ? Infinity : (GROUND_ROOMY ? 96 : 24) * 1048576, PIECE_IDLE = 30000;   // (computers 96 MB since 2026-12-17; built in the background, so never a hitch)
const pieceStats = { trims: 0, dropped: 0, bytes: 0 };
(() => {
  if (PIECE_CAP === Infinity || typeof pieceSet !== 'function' || typeof pieceSets === 'undefined') return;
  const orig = pieceSet, used = new Map();
  const msz = (m) => (m && m.col ? m.col.byteLength + (m.mat ? m.mat.byteLength : 0) + (m.surf && m.surf.n ? m.surf.n * 100 : 0) : 0);
  const size = (set) => { let t = msz(set.base); for (const p of set.parts || []) t += msz(p.m); return t; };
  let n = 0;
  function trim() {
    let tot = 0;
    const ready = [];
    for (const [k, set] of pieceSets) { const sz = size(set); tot += sz; if (set.ready) ready.push([k, sz, used.get(k) || 0]); }
    pieceStats.bytes = tot;
    if (tot <= PIECE_CAP) return;
    pieceStats.trims++;
    const now = performance.now();
    ready.sort((a, b) => a[2] - b[2]);
    for (const [k, sz, t] of ready) {
      if (tot <= PIECE_CAP * 0.75 || now - t < PIECE_IDLE) break;
      pieceSets.delete(k); used.delete(k); tot -= sz; pieceStats.dropped++;
    }
    pieceStats.bytes = tot;
  }
  pieceSet = function (...a) {
    const set = orig.apply(this, a);
    if (set) used.set(set.key, performance.now());
    if (++n % 240 === 0) trim();
    return set;
  };
  window.trimPieces = trim;
})();
function makeGround(painter, legacy, baked) {
  const T = GROUND_TILE, n = Math.ceil(WORLD / T), STRIP = 32;
  const tiles = new Map();            // tile number -> { g: canvas, d: canvas or null, used }, painted
  const pending = new Map();          // tile number -> { t, row }: being painted, STRIP rows at a time
  const index = Array.from({ length: n * n }, () => []);   // tile number -> the marks that reach it, in order
  let frameNo = 0, low = null, drawn = false;
  // Canvases of tiles let go are used again (cleared) rather than made afresh: on a phone, making and dropping
  // canvases while scrolling costs memory churn and pauses.
  const spare = [];
  let finished = 0;   // tiles finished so far
  // HD ground: a tile's canvas holds K pixels per world pixel (K = GK; baked sheets and old saves' pictures are at 1).
  const K = legacy ? 1 : baked ? baked.k || 1 : GK, TK = T * K;   // (a baked HD sheet: at its own K)
  const tileCanvas = () => { const c = spare.pop(); if (!c) return mkCanvas(TK, TK); const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, TK, TK); return c; };
  const tileOf = (tx, ty) => ty * n + tx;
  // How many painted tiles are kept: a roomy computer all of them (HD ground too: ~1 MB a tile at 512 px, Frostlight's 441
  // ~440 MB; a cap of 400 had tiles let go and painted again after radar jumps), a phone those round the view (HD ground: a
  // quarter as many, each four times the memory).
  const keepN = (seen) => (GROUND_ROOMY ? n * n : Math.max(Math.round(140 / (K * K)), seen * 3));
  const at = (k) => [(k % n) * T, Math.floor(k / n) * T];
  // With workers: the tiles wanted, in order (on screen nearest the middle first, then the ring round it), those
  // being worked out, and those whose pixels are back and wait to be finished on the main thread.
  const pool = legacy ? null : groundWorkers(), gen = ++groundGen;
  // The preview: the whole ground at a quarter size, worked out by the workers when they have nothing else to do
  // (and taken from every finished tile), shown blurred where a tile is not painted yet, instead of flat blocks.
  const PV = 4, pvDone = new Uint8Array(n * n), pvBusy = new Set();
  let pvCount = 0, released = false;   // tiles of the preview done; released: gl.js has the whole ground (stage 6)
  const pvMark = (k) => { if (!pvDone[k]) { pvDone[k] = 1; pvCount++; } };
  let shown = new Set();   // tiles on screen last frame as a stand-in: when they come in, they fade in
  // Baked ground (GroundSheets): the sheets decoded so far (a phone keeps the 12 last used), those loading; a tile is
  // cut from its sheet. If a file will not load, the ground is painted as before (bk.failed).
  const SH = GROUND_SHEET, per = Math.ceil(WORLD / SH);
  const bk = !legacy && baked ? { sheets: new Map(), loading: new Set(), keep: GROUND_ROOMY ? Infinity : 12, failed: false } : null;
  const fast = () => bk && !bk.failed;
  const fetchPic = (f) => fetch(baked.dir + f + (baked.q || '')).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.blob(); }).then((b) => createImageBitmap(b));
  if (bk) {
    fetchPic('preview.webp').then((bmp) => {
      if (bk.failed || released) return;
      const g = pvCtx(); g.drawImage(bmp, 0, 0);
      for (let k = 0; k < n * n; k++) pvMark(k);
    }).catch(() => {});
  }
  function sheetLoad(i) {
    bk.loading.add(i);
    fetchPic(i + '.webp').then((bmp) => {
      bk.loading.delete(i);
      bk.sheets.set(i, { bmp, used: frameNo });
      if (bk.sheets.size > bk.keep) {   // let the least recently used go (not one used this frame)
        const old = [...bk.sheets].filter(([, s]) => s.used < frameNo).sort((a, b) => a[1].used - b[1].used);
        for (let j = 0; j < old.length && bk.sheets.size > bk.keep; j++) bk.sheets.delete(old[j][0]);
      }
    }).catch((e) => { bk.loading.delete(i); bk.failed = true; if (typeof Report !== 'undefined' && Report.oops) Report.oops('groundSheet', e.message || e); });
  }
  // The wanted tiles whose sheet is in: ready to finish (cut out on the main thread, then the marks). Sheets that are
  // not in are asked for, four at a time, nearest first.
  function bakedFeed() {
    for (const k of queue) {
      if (tiles.has(k) || ready.has(k) || finishing.has(k)) continue;
      const [x0, y0] = at(k), i = Math.floor(y0 / SH) * per + Math.floor(x0 / SH), s = bk.sheets.get(i);
      if (s) { s.used = frameNo; ready.set(k, { bmp: s.bmp, sx: x0 % SH, sy: y0 % SH, w: Math.min(T, WORLD - x0), h: Math.min(T, WORLD - y0) }); }
      else if (!bk.loading.has(i) && bk.loading.size < 4) sheetLoad(i);
    }
  }
  let preview = null, pvCenter = 0;
  const pvCtx = () => { if (!preview) preview = mkCanvas(Math.ceil(WORLD / PV), Math.ceil(WORLD / PV)); return preview.getContext('2d'); };
  // The worst single steps of the last update (Report: stats.frames gp, gd, gm, gmk).
  const peak = { put: 0, dec: 0, mark: 0, mk: '' };
  let queue = [];
  const inflight = new Set(), ready = new Map(), bufs = [];   // bufs: pixel buffers back from tiles put in, sent out again
  // Tiles painted but for the marks of battle, drawn a few at a time (a tile on a busy battlefield can have
  // hundreds, too many for one frame): tile number -> { t, i: the next of index[k] to draw }. Shown once all are on.
  const finishing = new Map();
  function finishSome(k, until) {
    const f = finishing.get(k), list = index[k];
    if (!f.dr) {
      f.dr = 1;
      if (typeof lookDress === 'function') {
        const [x0, y0] = at(k), tg = f.t.g.getContext('2d');
        tg.save(); tg.scale(K, K);
        if (!f.baked && !legacy) paintPackedSquare(tg, x0, y0, T, T, K);
        if (K > 1 && !(f.baked && baked.shadows) && typeof cliffShadowPaint === 'function') cliffShadowPaint(tg, x0, y0, T, T);
        if (!(f.baked && baked.patched)) lookPatchTile(tg, x0, y0);
        if (!(f.baked && baked.dressed)) lookDress(tg, x0, y0);
        tg.restore();
      }
    }
    while (f.i < list.length) {
      const a = performance.now(), m = G.marks[list[f.i++]];
      drawOn(f.t, k, m);
      const dt = performance.now() - a;
      if (dt > peak.mark) { peak.mark = dt; peak.mk = m[1]; }
      if (until && performance.now() >= until) break;
    }
    if (f.i < list.length) return false;
    finishing.delete(k);
    f.t.used = frameNo;
    f.t.ver = (f.t.ver || 0) + 1; tiles.set(k, f.t); finished++;   // (ver: gl.js uploads a tile again when it changes)
    if (!pvDone[k] && pool) { const [x0, y0] = at(k), g = pvCtx(); g.imageSmoothingEnabled = true; g.drawImage(f.t.g, 0, 0, Math.min(T, WORLD - x0) * K, Math.min(T, WORLD - y0) * K, x0 / PV, y0 / PV, Math.min(T, WORLD - x0) / PV, Math.min(T, WORLD - y0) / PV); pvMark(k); }
    return true;
  }
  if (pool) {
    for (const w of pool.workers) w.postMessage({ init: true, gen, MAP, args: painter.args });
    pool.onTile = (m) => {
      if (m.gen !== gen) return;
      if (m.pv) {
        pvBusy.delete(m.k);
        if (m.ok && !pvDone[m.k]) { const [x0, y0] = at(m.k); pvCtx().putImageData(new ImageData(m.d, m.w, m.h), x0 / PV, y0 / PV); pvMark(m.k); }
        feed(); return;
      }
      inflight.delete(m.k);
      if (m.ok && !tiles.has(m.k)) ready.set(m.k, m);
      feed();
    };
  }
  const useWorkers = () => pool && !pool.failed;
  // Gives each idle worker the next wanted tile.
  function feed() {
    if (fast()) { bakedFeed(); return; }
    if (!useWorkers()) return;
    for (const w of pool.workers) {
      if (w.job !== null) continue;
      let k;
      while (queue.length) { const c = queue.shift(); if (!tiles.has(c) && !ready.has(c) && !inflight.has(c) && !pending.has(c) && !finishing.has(c)) { k = c; break; } }
      if (k === undefined) {
        // Nothing on or round the screen to paint: the preview's tile nearest the view not done yet.
        let best = -1, bd = Infinity;
        const cx = pvCenter % n, cy = Math.floor(pvCenter / n);
        for (let c = 0; c < n * n; c++) {
          if (pvDone[c] || pvBusy.has(c)) continue;
          const d = Math.abs(c % n - cx) + Math.abs(Math.floor(c / n) - cy);
          if (d < bd) { bd = d; best = c; }
        }
        if (best < 0) return;
        const [x0, y0] = at(best);
        w.job = best; pvBusy.add(best);
        w.postMessage({ gen, k: best, x: x0, y: y0, w: Math.min(T, WORLD - x0), h: Math.min(T, WORLD - y0), pv: PV });
        continue;
      }
      const [x0, y0] = at(k), buf = bufs.pop();
      w.job = k; inflight.add(k);
      w.postMessage({ gen, k, x: x0, y: y0, w: Math.min(T, WORLD - x0), h: Math.min(T, WORLD - y0), K, buf }, buf ? [buf] : []);
    }
  }
  // A tile whose pixels came back from a worker: into a canvas, bridges and scenery on top, then the marks (finishSome).
  function finish(k, m) {
    const [x0, y0] = at(k), t = { g: tileCanvas(), d: null, used: frameNo }, g = t.g.getContext('2d');
    const a = performance.now();
    if (m.bmp) {   // baked: the tile cut from its sheet, bridges and scenery included
      g.drawImage(m.bmp, m.sx * K, m.sy * K, m.w * K, m.h * K, 0, 0, m.w * K, m.h * K);
      peak.put = Math.max(peak.put, performance.now() - a);
      finishing.set(k, { t, i: 0, baked: true });
      return;
    }
    g.putImageData(new ImageData(m.d, m.w * K, m.h * K), 0, 0);
    if (bufs.length < 8) bufs.push(m.d.buffer);
    const b = performance.now();
    painter.decorate(g, x0, y0, m.w, m.h, 0, 0, K);
    peak.put = Math.max(peak.put, b - a); peak.dec = Math.max(peak.dec, performance.now() - b);
    finishing.set(k, { t, i: 0 });
  }
  function add(i) {
    const m = G.marks[i];
    const tx0 = Math.max(0, Math.floor(m[3] / T)), ty0 = Math.max(0, Math.floor(m[4] / T));
    const tx1 = Math.min(n - 1, Math.floor(m[5] / T)), ty1 = Math.min(n - 1, Math.floor(m[6] / T));
    let drawn = false;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const k = tileOf(tx, ty);
      index[k].push(i);
      const t = tiles.get(k);
      if (t) { if (!drawn) { markPic(m); drawn = true; } copyOn(t, k, m); }   // (a tile still being painted gets it when finished)
    }
  }
  // A mark is drawn once into a scratch picture at its box, then copied onto each tile it reaches: drawn straight
  // onto tiles, its smoothed edges would come out a little differently on either side of a tile's edge.
  let scratch = null;
  // (HD ground: the scratch picture at the tiles' K pixels per world pixel; markCanvas, gl.js stage 6, is only used at 1)
  function markPic(m) {
    const bx = Math.floor(m[3]), by = Math.floor(m[4]), w = (Math.ceil(m[5]) - bx + 1) * K, h = (Math.ceil(m[6]) - by + 1) * K;
    if (!scratch || scratch.width < w || scratch.height < h) scratch = mkCanvas(Math.max(w, scratch ? scratch.width : 256), Math.max(h, scratch ? scratch.height : 256));
    const g = scratch.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    g.save(); g.scale(K, K); g.translate(-bx, -by); g._gk = K; drawMark(g, m); g._gk = 1; g.restore();
  }
  function copyOn(t, k, m) {
    if (m[0] === 'd' && !t.d) t.d = tileCanvas();
    const [x0, y0] = at(k), bx = Math.floor(m[3]), by = Math.floor(m[4]), w = (Math.ceil(m[5]) - bx + 1) * K, h = (Math.ceil(m[6]) - by + 1) * K;
    (m[0] === 't' ? t.g : t.d).getContext('2d').drawImage(scratch, 0, 0, w, h, (bx - x0) * K, (by - y0) * K, w, h);
    t.ver = (t.ver || 0) + 1;   // (gl.js: upload it again)
  }
  function drawOn(t, k, m) { markPic(m); copyOn(t, k, m); }
  // Paints some more of tile k (rows STRIP at a time until `until`, or all of it); true once it is done.
  function paintSome(k, until) {
    if (finishing.has(k)) return finishSome(k, until);
    const [x0, y0] = at(k), w = Math.min(T, WORLD - x0), h = Math.min(T, WORLD - y0);
    let p = pending.get(k);
    if (!p) pending.set(k, p = { t: { g: tileCanvas(), d: null, used: frameNo }, row: 0 });
    const g = p.t.g.getContext('2d');
    if (legacy) {
      g.drawImage(legacy.g, x0, y0, w, h, 0, 0, w, h);
      p.t.d = tileCanvas(); p.t.d.getContext('2d').drawImage(legacy.d, x0, y0, w, h, 0, 0, w, h);
      p.row = h;
    }
    while (p.row < h) {
      const rows = Math.min(STRIP, h - p.row);
      painter.paint(g, x0, y0 + p.row, w, rows, 0, p.row, K);
      p.row += rows;
      if (until && performance.now() >= until) break;
    }
    if (p.row < h) return false;
    pending.delete(k);
    finishing.set(k, { t: p.t, i: 0 });
    return finishSome(k, until);
  }
  // Keeps at most `keep` tiles: the least recently seen go first (never one seen this frame).
  function trim(keep) {
    if (tiles.size <= keep) return;
    const old = [...tiles].filter(([, t]) => t.used < frameNo - 1).sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < old.length && tiles.size > keep; i++) { const t = old[i][1]; spare.push(t.g); if (t.d) spare.push(t.d); tiles.delete(old[i][0]); }
    if (spare.length > 48) spare.length = 48;
  }
  // A stand-in for a tile not painted yet: the minimap's colours, one pixel a cell.
  function lowRes() {
    if (low && low.width === MAP) return low;
    low = mkCanvas(MAP, MAP);
    const g = low.getContext('2d'), cols = terrainMini();
    for (let i = 0; i < NCELLS; i++) { g.fillStyle = cols[G.terr[i]]; g.fillRect(i % MAP, Math.floor(i / MAP), 1, 1); }
    return low;
  }
  // The tiles over world rect (sx, sy, sw, sh), nearest its middle first.
  // keepTile (the iso view, ui.js): of the tiles in the box, only those that show on the screen (pad: how far round it).
  let keepTile = null;
  const tilesIn = (sx, sy, sw, sh, pad) => {
    const out = [], mx = sx + sw / 2, my = sy + sh / 2;
    for (let ty = Math.max(0, Math.floor(sy / T)); ty <= Math.min(n - 1, Math.floor((sy + sh - 1) / T)); ty++)
      for (let tx = Math.max(0, Math.floor(sx / T)); tx <= Math.min(n - 1, Math.floor((sx + sw - 1) / T)); tx++) if (!keepTile || keepTile(tx * T, ty * T, T, pad || 0)) out.push(tileOf(tx, ty));
    const dist = (k) => { const [x, y] = at(k); return Math.hypot(x + T / 2 - mx, y + T / 2 - my); };
    return out.sort((a, b) => dist(a) - dist(b));
  };
  return {
    add, tiles, missing: 0,
    diag: () => ({ tiles: tiles.size, spare: spare.length, K, bakedHD: !!(baked && baked.k > 1), tilePx: TK, tileMB: Math.round((tiles.size * 2 + spare.length) * TK * TK * 4 / 1048576), baked: !!baked, legacy: !!legacy, keep: keepN(0) }),   // (diag.js: the ground's canvases; d layers counted as one each)
    get bakedOk() { return fast(); },   // (the baked sheets still load: look.js leaves the crags' shadows to them)
    // Before drawing a frame of view rect (sx, sy, sw, sh): paints what is missing on screen for up to `ms`
    // milliseconds, then (`ahead` ms) the tiles in a ring round it, so scrolling finds them ready. The first frame
    // paints all it shows, however long that takes (without workers only).
    // With workers, `ms` is the time for finishing tiles whose pixels are back, on screen first, and the workers are
    // given the tiles on screen, then the ring.
    keep(fn) { keepTile = fn; },
    // gl.js stage 6 (the whole ground on the GPU, compressed): where the baked sheets are, a mark drawn on its own (the
    // scratch picture, its box at m[3..6]), and release(): the tiles, sheets and preview let go, nothing painted until
    // `resident` is cleared again (WebGL failed: the tiles come back as before).
    src: baked && !legacy ? { dir: baked.dir, q: baked.q || '', per, SH, dressed: !!baked.dressed, etc: !!baked.etc, k: baked.k || 1 } : null,
    markCanvas(m) { markPic(m); return scratch; },
    resident: false,
    release() {
      this.resident = true; released = true; this.missing = 0; this.blocky = 0;
      tiles.clear(); pending.clear(); finishing.clear(); ready.clear(); queue = []; spare.length = 0; shown = new Set();
      if (bk) bk.sheets.clear();
      preview = null; low = null; pvDone.fill(0); pvCount = 0;
    },
    update(sx, sy, sw, sh, ms, ahead) {
      if (this.resident) { this.missing = 0; return; }
      released = false;
      frameNo++;
      peak.put = peak.dec = peak.mark = 0; peak.mk = '';
      pvCenter = tileOf(Math.max(0, Math.min(n - 1, Math.floor((sx + sw / 2) / T))), Math.max(0, Math.min(n - 1, Math.floor((sy + sh / 2) / T))));
      const tIn = performance.now(), had = finished;
      try { this.upd(sx, sy, sw, sh, ms, ahead); } finally { this.ms = performance.now() - tIn; this.made = finished - had; }
    },
    ms: 0, made: 0, peak, blocky: 0,   // the last update's time, tiles finished and worst steps (Report: stats.frames)
    upd(sx, sy, sw, sh, ms, ahead) {
      const t0 = performance.now(), seen = tilesIn(sx, sy, sw, sh);
      // The first frame too: it waits behind the deploying card (ui.js) while the workers paint, rather than painting
      // everything on screen here (over a second on a phone, the game frozen at the start of every battle and of the menu).
      // (A first frame given all the time it wants, as tests do, still paints it all here.)
      if (fast() || (useWorkers() && (drawn || ms < 1e6))) {   // (baked: the first frame waits for its sheets too, behind the deploying card)
        const want = seen.filter((k) => !tiles.has(k));
        for (const k of tilesIn(sx - T, sy - T, sw + 2 * T, sh + 2 * T, T)) if (!tiles.has(k) && !want.includes(k)) want.push(k);
        const near = want.length;
        // A roomy computer, once the preview is done: the rest of the map, nearest the view first, a few at a time
        // (finished with the `ahead` time only, after what is on and round the screen).
        if (GROUND_ROOMY && pvCount === n * n && tiles.size + finishing.size < Math.min(n * n, keepN(0))) {
          const cx = pvCenter % n, cy = Math.floor(pvCenter / n), more = [], has = new Set(want);
          for (let c = 0; c < n * n; c++) if (!tiles.has(c) && !has.has(c)) more.push([Math.abs(c % n - cx) + Math.abs(Math.floor(c / n) - cy), c]);
          more.sort((a, b) => a[0] - b[0]);
          for (let i = 0; i < Math.min(more.length, (pool ? pool.workers.length : 2) + 4); i++) want.push(more[i][1]);
        }
        for (let i = 0; i < want.length; i++) {
          const k = want[i];
          if (performance.now() >= t0 + (i < near ? ms : Math.min(ms, ahead))) break;
          if (!finishing.has(k)) { const m = ready.get(k); if (!m) continue; ready.delete(k); finish(k, m); }
          finishSome(k, t0 + ms);
        }
        if (ready.size > 16) for (const k of [...ready.keys()]) if (!want.includes(k)) ready.delete(k);   // scrolled away before finished
        queue = want;
        feed();
      } else {
        for (const k of seen) if (!tiles.has(k) && !paintSome(k, drawn ? t0 + ms : 0) && drawn) break;
      }
      drawn = true;
      if (!fast() && !useWorkers() && performance.now() < t0 + ms) {
        const ring = tilesIn(sx - T, sy - T, sw + 2 * T, sh + 2 * T, T).filter((k) => !tiles.has(k));
        const until = performance.now() + ahead;
        for (const k of ring) if (!paintSome(k, until) || performance.now() >= until) break;
      }
      let missing = 0, blocky = 0;
      const now = performance.now(), wasShown = shown;
      shown = new Set();
      for (const k of seen) {
        const t = tiles.get(k);
        if (t) { t.used = frameNo; if (wasShown.has(k)) t.born = now; }   // was a stand-in on screen last frame: fade in
        else { missing++; shown.add(k); if (!pvDone[k]) blocky++; }
      }
      this.missing = missing;   // tiles on screen still showing a stand-in (tests)
      this.blocky = blocky;     // of those, with no preview yet: the flat minimap colours
      trim(keepN(seen.length));
    },
    // For the WebGL renderer (gl.js): the tile size, tiles across, a tile's corner, the tiles of a box, a painted tile
    // ({ g, d, ver }) or none, and the stand-in for unpainted ground (a pixel a cell).
    K,   // (HD ground: the tiles' pixels per world pixel)
    gl: { T, K, n, at, tilesIn: (sx, sy, sw, sh) => tilesIn(sx, sy, sw, sh), tile: (k) => tiles.get(k), low: () => lowRes(),
      // the preview (quarter size, PV) as the stand-in where it is done, and how many of its tiles are (it changes)
      PV, preview: () => preview, pvN: () => pvCount, pvHas: (k) => pvDone[k] === 1, fade: GROUND_FADE },
    // Draws one layer ('t' the ground, 'd' the wrecks and bodies) of world rect (sx, sy, sw, sh) into g at (dx, dy).
    // The raised ground (look.js hillWarp): the chunks (HILL_CH px squares of the world grid, inside one tile) of world
    // rect (sx, sy, sw, sh), and one layer of one chunk drawn in g (its transform already set: hillWarp set).
    chunks(sx, sy, sw, sh) {
      const N = HILL_CH, out = [], S = VIEW.s, C = VIEW.c;
      if (sw <= 0 || sh <= 0) return out;
      for (const k of tilesIn(sx, sy, sw, sh)) {
        const [x0, y0] = at(k), xe = Math.min(x0 + T, WORLD), ye = Math.min(y0 + T, WORLD);
        const a0 = Math.max(x0, Math.floor(sx / N) * N), b0 = Math.max(y0, Math.floor(sy / N) * N), a1 = Math.min(xe, sx + sw), b1 = Math.min(ye, sy + sh);
        if (a1 <= a0 || b1 <= b0) continue;
        if (hillTileFlat(k, x0, y0, xe, ye)) { out.push({ k, X0: Math.max(x0, sx), Y0: Math.max(y0, sy), X1: a1, Y1: b1, key: x0 * S + y0 * C, fit: HILL_FLAT_FIT }); continue; }   // flat: one piece
        for (let Y = b0; Y < b1; Y += N) for (let X = a0; X < a1; X += N) out.push({ k, X0: X, Y0: Y, X1: Math.min(X + N, xe), Y1: Math.min(Y + N, ye), key: X * S + Y * C });
      }
      return out;
    },
    drawChunk(g, c, layer) {
      const t = tiles.get(c.k), [x0, y0] = at(c.k), L = HILL_LAP, { X0, Y0, X1, Y1 } = c, w = X1 - X0, h = Y1 - Y0;
      if (t) {
        t.born = 0;
        const img = layer === 't' ? t.g : t.d;
        if (img) g.drawImage(img, (X0 - x0) * K, (Y0 - y0) * K, w * K, h * K, X0 - L, Y0 - L, w + 2 * L, h + 2 * L);
      } else if (layer === 't') {
        if (pvDone[c.k] && preview) { g.imageSmoothingEnabled = true; g.drawImage(preview, X0 / PV, Y0 / PV, w / PV, h / PV, X0 - L, Y0 - L, w + 2 * L, h + 2 * L); g.imageSmoothingEnabled = false; }
        else g.drawImage(lowRes(), X0 / CELL, Y0 / CELL, w / CELL, h / CELL, X0 - L, Y0 - L, w + 2 * L, h + 2 * L);
      }
    },
    draw(g, layer, sx, sy, sw, sh, dx, dy) {
      if (sw <= 0 || sh <= 0) return;
      for (const k of tilesIn(sx, sy, sw, sh)) {
        const t = tiles.get(k), [x0, y0] = at(k);
        const ix = Math.max(sx, x0), iy = Math.max(sy, y0), iw = Math.min(sx + sw, x0 + T, WORLD) - ix, ih = Math.min(sy + sh, y0 + T, WORLD) - iy;
        if (iw <= 0 || ih <= 0) continue;
        const standIn = () => {
          if (pvDone[k] && preview) {   // the preview, blurred up
            const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = true;
            g.drawImage(preview, ix / PV, iy / PV, iw / PV, ih / PV, dx + ix - sx, dy + iy - sy, iw, ih);
            g.imageSmoothingEnabled = sm;
          } else g.drawImage(lowRes(), ix / CELL, iy / CELL, iw / CELL, ih / CELL, dx + ix - sx, dy + iy - sy, iw, ih);
        };
        if (!t) { if (layer === 't') standIn(); continue; }
        const c = layer === 't' ? t.g : t.d;
        if (!c) continue;
        const age = t.born ? (performance.now() - t.born) / GROUND_FADE : 1;
        if (age < 1) {   // coming in: over its stand-in, more of it each frame
          if (layer === 't') standIn();
          const a = g.globalAlpha; g.globalAlpha = a * Math.max(0, age);
          g.drawImage(c, (ix - x0) * K, (iy - y0) * K, iw * K, ih * K, dx + ix - sx, dy + iy - sy, iw, ih);
          g.globalAlpha = a;
        } else { t.born = 0; g.drawImage(c, (ix - x0) * K, (iy - y0) * K, iw * K, ih * K, dx + ix - sx, dy + iy - sy, iw, ih); }
      }
    },
    // The whole of one layer in one picture (tests only: too big for a phone on large maps).
    whole(layer) {
      const c = mkCanvas(WORLD, WORLD), g = c.getContext('2d');
      for (let k = 0; k < n * n; k++) {
        if (!tiles.has(k)) paintSome(k, 0);
        const t = tiles.get(k), cv = layer === 't' ? t.g : t.d, [x0, y0] = at(k);
        if (cv) g.drawImage(cv, x0, y0, cv.width / K, cv.height / K);
      }
      return c;
    },
    forget() { tiles.clear(); pending.clear(); ready.clear(); finishing.clear(); },
    // The map editor (editorCarry): a finished tile of the last build whose ground is unchanged, taken as it is.
    adopt(k, t) {
      if (tiles.has(k) || pending.has(k) || finishing.has(k)) return;
      ready.delete(k); t.used = frameNo; t.ver = (t.ver || 0) + 1; tiles.set(k, t); finished++;
      if (!pvDone[k]) { const [x0, y0] = at(k), g = pvCtx(); g.imageSmoothingEnabled = true; g.drawImage(t.g, 0, 0, Math.min(T, WORLD - x0) * K, Math.min(T, WORLD - y0) * K, x0 / PV, y0 / PV, Math.min(T, WORLD - x0) / PV, Math.min(T, WORLD - y0) / PV); pvMark(k); }
    },
    previewDone: () => pvDone.reduce((a, v) => a + v, 0) / (n * n),   // (tests)
  };
}
// The two layers marks are drawn on (G.tctx, G.dctx), and a new battle's ground.
const GROUND_LAYER = { layer: 't' }, DECAL_LAYER = { layer: 'd' };
// The hidden start-menu world uses the default map. Avoid warming its terrain pack
// and vegetation caches before the player has even picked a battlefield.
let buildingMenuGround = false;
function newGround(g, legacy) {
  // (phones and tablets: a battle of more than two sides with the ordinary sprites, SpriteSheets.setHd)
  SpriteSheets.setHd(!(typeof GROUND_ROOMY !== 'undefined' && !GROUND_ROOMY && g.teams.length > 2));
  SpriteSheets.need(['burnt'].concat(g.teams.map((t) => t.faction + (t.variant | 0))));   // this battle's colours, baked (models.js)
  if (typeof RHVeh !== 'undefined' && RHVeh.prepare) RHVeh.prepare(g.teams);   // (V13 Phase 3: the HD vehicles in this battle's colours, made behind the loading card, not in its first seconds)
  g.marks = g.marks || [];
  g.tctx = GROUND_LAYER; g.dctx = DECAL_LAYER;
  const id = validMap(g.mapId), man = GroundSheets.manifest, bm = GroundSheets.ok() && man && man.maps && man.maps[id];
  if (typeof tpackFenSet === 'function') tpackFenSet(!!MAPS[id].fenGround);
  const baked0 = GK === 1 && bm && bm.key === groundKey(g) ? { dir: 'grounds/' + id + '/', q: '?k=' + bm.key + (man.code ? '.' + man.code : ''), patched: !!man.patched, dressed: !!bm.dressed, etc: !!bm.etc } : null;
  const hm = GK > 1 && GroundSheetsHD.ok() ? GroundSheetsHD.manifest : null, hb = hm && hm.maps && hm.maps[id];
  const bakedHD = hb && hb.key === groundKey(g) && hm.k === GK ? { dir: 'grounds-hd/' + id + '/', q: '?k=' + hb.key + '.' + hm.code, patched: !!hm.patched, dressed: !!hb.dressed, shadows: !!hm.shadows, etc: !!hb.etc, k: hm.k } : null;
  if (buildingMenuGround && id === 'bridge') g.menuPreview = true;
  const preview = g.menuPreview, baked = preview ? null : baked0 || bakedHD;   // (the hidden menu world never fetches the baked sheets)
  const painter = makeMapPainter(g.terr, groundSeed(g), g.road, g.bridges, g.cliff, g.ford, mapTheme(g.mapId), MAPS[id].bridge, g.hgt, mesaTops(g.mapId), g.mapId, preview);
  // (V5: its scree tile is in the artwork fetched only for its map: the ground made again once it is in, unless baked)
  if (!preview && typeof tpackV6ArtFor === 'function' && tpackV6ArtFor(g.mapId) && !tpackV6ArtReady()) tpackV6Load().then(() => {
    if (MAPS[id].fenGround || typeof G === 'undefined' || G !== g || !g.ground || g.ground.v6re) return;
    if (!baked) { newGround(g, legacy); g.ground.v6re = true; return; }
    // (baked ground: it was baked with the package; only the stones standing on it (boulders, abutments) made again with it)
    const p2 = groundPainter(g.terr, groundSeed(g), g.road, g.bridges, g.cliff, g.ford, mapTheme(g.mapId), MAPS[id].bridge, g.hgt, mesaTops(g.mapId), mapExtra(g.mapId));
    g.ground.rocks = p2.rocks(); g.ground.v6re = true;
  });
  if (!preview && !baked && !MAPS[id].fenGround && typeof tpackV5P2 === 'function' && tpackV5P2(g.mapId) && !tpackV5Ready()) tpackV5Load().then(() => { if (typeof G !== 'undefined' && G === g && g.ground && !g.ground.v5re) { newGround(g, legacy); g.ground.v5re = true; } });
  g.ground = makeGround(painter, legacy, baked);
  g.ground.baked = !!baked; g.ground.painter = painter;
  // The trees, drawn live over the ground (treesInView, drawTree); an old save's ground pictures have them painted in.
  g.ground.trees = legacy || (typeof HEADLESS !== 'undefined' && HEADLESS) ? [] : painter.trees();
  g.ground.rocks = legacy || (typeof HEADLESS !== 'undefined' && HEADLESS) || !painter.rocks ? [] : painter.rocks();
  if (!preview && typeof tpackV10Prebuild === 'function') tpackV10Prebuild(g);   // (V11: the resource tiles made while the Loading card shows)
  if (typeof tpackV11BridgeFor === 'function' && tpackV11BridgeFor(g.mapId) && !(typeof HEADLESS !== 'undefined' && HEADLESS)) tpackV11BridgeLoad(g);   // (V11 Phase 4A: the bridge's modules, while the Loading card shows)
  g.ground.low = legacy || (typeof HEADLESS !== 'undefined' && HEADLESS) || !painter.low ? [] : painter.low() || [];   // (V7 Phase 2: the undergrowth, lowVegDraw)
  if (MAPS[id].fenGround && !legacy && !(typeof HEADLESS !== 'undefined' && HEADLESS)) {
    if (typeof tpackFenTrees === 'function') tpackFenTrees(g);
    if (typeof tpackFenRocks === 'function') tpackFenRocks(g);
  }
  if (typeof lowVegReset === 'function') lowVegReset();
  const G0 = G; G = g;   // (add reads G.marks)
  try { for (let i = 0; i < g.marks.length; i++) g.ground.add(i); } finally { G = G0; }
}

// The map editor's real view is rebuilt after every change (ui.js EditorHooks.live). Rebuilt from nothing, a big map's
// whole ground and every crag were painted again (Lakeside: about a minute of blurred ground and crags rising in, owner
// 2026-11-25). Here the new battle g takes from the last one (old) every ground tile and crag whose inputs are the same:
// the cells within EDIT_KEEP_M cells (terrain, cliffs, shallows, ore, blocked, hills, houses, roads) and, for a tile,
// the scenery stamps over it. Only what is near the change is painted again.
const EDIT_KEEP_M = 6;
function editorCarry(old, g) {
  if (!old || !g || old === g || !old.ground || !g.ground || old.terr.length !== g.terr.length) return null;
  if (old.ground.resident || g.ground.resident || old.ground.baked || g.ground.baked) return null;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // (the editor replaces MAPS[id] before each build: what the old one was built from is kept as G.editMap)
  if (old.mapId !== g.mapId || !old.editMap || !g.editMap || !same(old.editMap, g.editMap) || groundSeed(old) !== groundSeed(g)) return null;
  const ch = new Uint8Array(NCELLS), mark = (cx, cy) => { if (cx >= 0 && cy >= 0 && cx < MAP && cy < MAP) ch[cy * MAP + cx] = 1; };
  const arr = (a, b) => { if (!a || !b) { if (a !== b) ch.fill(1); return; } for (let i = 0; i < NCELLS; i++) if (a[i] !== b[i]) ch[i] = 1; };
  arr(old.terr, g.terr); arr(old.cliff, g.cliff); arr(old.ford, g.ford); arr(old.ore, g.ore); arr(old.gem, g.gem); arr(old.block, g.block); arr(old.hgt, g.hgt);
  // Houses and roads: those not in both, their cells.
  const hk = (h) => [h.cx, h.cy, h.w, h.h, h.type].join(), hb = new Set(g.houses.map(hk)), ha = new Set(old.houses.map(hk));
  for (const [list, other] of [[old.houses, hb], [g.houses, ha]]) for (const h of list) if (!other.has(hk(h))) for (let y = h.cy; y < h.cy + h.h; y++) for (let x = h.cx; x < h.cx + h.w; x++) mark(x, y);
  const rk = (l) => JSON.stringify(l), rb = new Set((g.road || []).map(rk)), ra = new Set((old.road || []).map(rk));
  for (const [list, other] of [[old.road || [], rb], [g.road || [], ra]]) for (const l of list) if (!other.has(rk(l))) for (const p of l) { const x = Array.isArray(p) ? p[0] : p.x, y = Array.isArray(p) ? p[1] : p.y; mark(Math.floor(x / CELL), Math.floor(y / CELL)); }
  // Bridges (each drawn over its own box): those not in both, the cells of their box.
  const bk = (b) => JSON.stringify([b.a.x, b.a.y, b.b.x, b.b.y, b.w]), bb = new Set((g.bridges || []).map(bk)), ba = new Set((old.bridges || []).map(bk));
  for (const [list, other] of [[old.bridges || [], bb], [g.bridges || [], ba]]) for (const b of list) if (!other.has(bk(b))) {
    const e = b.w / 2 + 12;
    for (let y = Math.floor((Math.min(b.a.y, b.b.y) - e) / CELL); y <= Math.floor((Math.max(b.a.y, b.b.y) + e) / CELL); y++)
      for (let x = Math.floor((Math.min(b.a.x, b.b.x) - e) / CELL); x <= Math.floor((Math.max(b.a.x, b.b.x) + e) / CELL); x++) mark(x, y);
  }
  // Grown by M cells (a summed table: is anything changed in a box).
  const M = EDIT_KEEP_M, W = MAP + 1, sum = new Int32Array(W * W);
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) sum[(y + 1) * W + x + 1] = ch[y * MAP + x] + sum[y * W + x + 1] + sum[(y + 1) * W + x] - sum[y * W + x];
  const any = (x0, y0, x1, y1) => { x0 = Math.max(0, x0 - M); y0 = Math.max(0, y0 - M); x1 = Math.min(MAP - 1, x1 + M); y1 = Math.min(MAP - 1, y1 + M); return sum[(y1 + 1) * W + x1 + 1] - sum[y0 * W + x1 + 1] - sum[(y1 + 1) * W + x0] + sum[y0 * W + x0] > 0; };
  let tiles = 0, crags = 0;
  // Ground tiles (finished ones: no marks of battle in the editor).
  const go = old.ground, gn = g.ground, T = GROUND_TILE, n = Math.ceil(WORLD / T);
  if (go.painter && gn.painter && go.tiles && gn.adopt) {
    const sa = go.painter.stamps(), sb = gn.painter.stamps();
    const over = (list, X0, Y0) => list.filter((s) => s.x1 > X0 && s.x0 < X0 + T && s.y1 > Y0 && s.y0 < Y0 + T);
    for (const [k, t] of go.tiles) {
      const X0 = (k % n) * T, Y0 = Math.floor(k / n) * T;
      if (any(Math.floor(X0 / CELL), Math.floor(Y0 / CELL), Math.floor((X0 + T - 1) / CELL), Math.floor((Y0 + T - 1) / CELL))) continue;
      const a = over(sa, X0, Y0), b = over(sb, X0, Y0);
      if (a.length !== b.length || a.some((s, i) => s.s !== b[i].s || s.x !== b[i].x || s.y !== b[i].y || !!s.bush !== !!b[i].bush)) continue;
      gn.adopt(k, t); tiles++;
    }
  }
  // Crags (look.js): the pictures of cliff cells with nothing changed near.
  if (typeof cliffLook !== 'undefined' && cliffLook && cliffLook.g === old && typeof cliffLookFor === 'function') {
    const La = cliffLook, G0 = G; G = g;
    try {
      const Lb = cliffLookFor();
      for (const [c, p] of La.pics) {
        if (!Lb.cells.has(c) || (p && p.baked)) continue;
        const x = c % MAP, y = (c / MAP) | 0;
        if (any(x, y, x, y)) continue;
        if (p) p.born = 0;
        Lb.pics.set(c, p); crags++;
      }
    } finally { G = G0; }
  }
  return { tiles, crags };
}

// ---------------------------------------------------------------------------
// Units & structures
// ---------------------------------------------------------------------------
function flash(g, x, y, s) {
  g.fillStyle = 'rgba(255,200,80,0.55)';
  g.beginPath(); g.arc(x, y, s + 1.5, 0, 7); g.fill();
  g.fillStyle = '#fff8d8'; g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
  g.fillStyle = 'rgba(255,220,120,0.9)'; g.fillRect(Math.round(x - s - 1), Math.round(y), s * 2 + 2, 1); g.fillRect(Math.round(x), Math.round(y - s - 1), 1, s * 2 + 2);
}

// Soldiers standing about fidget: they look around, rest or shoulder their weapons, check
// their sights, stretch, juggle a grenade and, after a long quiet spell, drop for push-ups.
// Purely for show, timed from game time and each soldier's id.
const IDLES = {
  rifle: ['look', 'rest', 'aim', 'stretch', 'look', 'pushups', 'none'],
  rocket: ['look', 'rest', 'stretch', 'look', 'pushups', 'none'],
  grenadier: ['look', 'juggle', 'rest', 'stretch', 'pushups', 'none'],
  pilot: ['look', 'rest', 'stretch', 'none'],
  technician: ['look', 'rest', 'stretch', 'look', 'none'],
  sniper: ['look', 'aim', 'aim', 'rest', 'none'],
  flamer: ['look', 'stretch', 'look', 'none'],
  spec: ['look', 'aim', 'stretch', 'rest', 'none'],
};
function idlePose(u, t) {
  if (u.moving || u.stance || u.target || u.fireT > 0 || u.chute > 0 || u.alt > 0) { u.idleFrom = t; return null; }
  if (u.idleFrom === undefined) u.idleFrom = t;
  const still = t - u.idleFrom;
  if (still < 3) return null;
  const CY = 8, off = hash3(u.id, 3, 7) * CY, tt = still + off, cyc = Math.floor(tt / CY), ct = tt % CY;
  const list = IDLES[u.type] || IDLES.rifle;
  let kind = list[Math.floor(hash3(u.id, cyc, 11) * list.length)];
  if (kind === 'pushups' && still < 15) kind = 'look';
  const dur = kind === 'pushups' ? 5.5 : kind === 'stretch' ? 2 : 2.5 + hash3(u.id, cyc, 5) * 2.5;
  if (ct > dur || kind === 'none') return null;
  switch (kind) {
    case 'look': return { frame: 0, turn: Math.sin(ct * 1.7) * 0.8 };
    case 'rest': return { frame: 6 };
    case 'aim': return { frame: ct < 0.4 || ct > dur - 0.4 ? 6 : 7 };
    case 'stretch': return { frame: 10 };
    case 'juggle': return { frame: Math.floor(ct / 0.4) % 2 ? 3 : 0 };
    case 'pushups': return { frame: ct < 0.5 || ct > dur - 0.4 ? 5 : Math.floor((ct - 0.5) / 0.45) % 2 ? 9 : 8 };
  }
  return null;
}
// Unit sprites are made the first time they are drawn (models.js sprite), which stalls a frame when a big fight
// comes into view. warmSprites (ui.js, a couple of ms a frame) makes them ahead: for the kind of unit on the map
// nearest the view not done yet, every facing of its hull and turret (both looks of a V2 and an Ore Truck), and a
// soldier's common poses (standing, walking, firing, crouching, prone).
const WARM_POSES = [0, 1, 12, 2, 13, 7, 4, 5, 14, 15];
const warmDone = new Set();
let warmJobs = [], warmIdleT = 0;
function warmSprites(budgetMs, cx, cy) {
  if (!G || (typeof HEADLESS !== 'undefined' && HEADLESS)) return;
  const t0 = performance.now();
  while (performance.now() - t0 < budgetMs) {
    if (!warmJobs.length) {
      if (t0 < warmIdleT) return;
      let best = null, bd = Infinity;
      for (const e of G.entities) {
        if (!e.alive || e.kind !== 'unit' || warmDone.has(e.type + e.faction + (G.teams[e.team].variant | 0))) continue;
        const d = Math.hypot(e.x - cx, e.y - cy);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) { warmIdleT = t0 + 1000; return; }   // all done: look again in a second
      const v = G.teams[best.team].variant | 0, def = best.def, f = best.faction;
      warmDone.add(best.type + f + v);
      if (best.cls === 'inf') {
        for (const pose of WARM_POSES) {
          if (pose === 7 && (best.type === 'rocket' || best.type === 'grenadier' || best.type === 'pilot' || best.type === 'technician' || best.type === 'engineer' || best.type === 'flamer')) continue;
          for (let i = 0; i < 16; i++) warmJobs.push({ v, run: () => infSprite({ type: best.type, faction: f, face: i * Math.PI / 8 }, palFor(f), pose) });
        }
      } else {
        const looks = def.draw === 'v2' ? [0, 1, 2, 3].flatMap((k) => [{ cd: 0, setup: k / 3 }, { cd: 2, setup: k / 3 }]) : def.draw === 'sandstorm' ? [0, 1, 2, 3].flatMap((k) => [{ cd: 0, setup: k / 3 }, { cd: 5, setup: k / 3 }]) : def.draw === 'harv' ? [{ load: 0 }, { load: def.capacity }]
          : def.type === 'comanche' ? [0, 1, 2].map((k) => ({ bay: k / 2 })) : [{}];
        const wreck = !warmDone.has('burnt' + best.type) && def.cls !== 'air';   // its wreck too (bakeWreck), once per type
        if (wreck) warmDone.add('burnt' + best.type);
        for (let i = 0; i < FACINGS; i++) {
          const a = i * Math.PI * 2 / FACINGS;
          for (const l of looks) warmJobs.push({ v, run: () => hullSprite({ def, faction: f, face: a, ...l }, palFor(f)) });
          warmJobs.push({ v, run: () => turretSprite({ def, faction: f, tface: a }, palFor(f)) });
          if (wreck) warmJobs.push({ v, run: () => { hullSprite({ def, face: a, tface: a, load: 0 }, BURNT); turretSprite({ def, tface: a }, BURNT); } });
        }
      }
    }
    const j = warmJobs.shift(), keep = drawVar, spend = spriteSpend;
    drawVar = j.v; spriteSpend = -1e9;
    try { j.run(); } finally { drawVar = keep; spriteSpend = spend; }
  }
}
const INF_ANIM = new WeakMap(), WALK = [1, 12, 2, 13];   // per soldier: when they last changed stance and last fired (drawing only)
// A vehicle just out of the War Factory (world.js updateDoors) is drawn rolling from the doorway to where it stands,
// coming out of the dark over EMERGE.
// Where a vehicle rolling out of the War Factory is drawn (drawUnit), for the height it is drawn at (look.js standLift).
function emergePos(u) {
  const ek = u.outT == null ? 1 : (G.t - u.outT) / (u.outD || EMERGE);
  if (!(ek >= 0 && ek < 1)) return [u.x, u.y];
  const e = ek * (2 - ek);
  return [u.outX + (u.x - u.outX) * e, u.outY + (u.y - u.outY) * e];
}
// Raised road bridges: paint the wearing course in deck coordinates. The deck slices
// follow the ramps; the dusty apron beyond each abutment lies flat on the bank.
function asphaltDeck(g, L, bw, seed) {
  const r = rng(seed), half = bw / 2;
  g.fillStyle = '#555455'; g.fillRect(0, -half, L, bw);
  for (const side of [-1, 1]) {
    for (const v of [0.28, 0.65]) {
      const y = side * half * v, tyre = g.createLinearGradient(0, y - 6, 0, y + 6);
      tyre.addColorStop(0, '#27252800'); tyre.addColorStop(0.5, '#27252855'); tyre.addColorStop(1, '#27252800');
      g.fillStyle = tyre; g.fillRect(0, y - 6, L, 12);
    }
    g.fillStyle = '#e1d8b55c'; g.fillRect(14, side * (half - 10), L - 28, 1);
    g.fillStyle = '#15192488'; g.fillRect(13, side * (half - 4) - 3, L - 26, 6);
  }
  for (let x = 14; x < L - 14; x++) if ((x - 14) % 18 < 16) {
    g.fillStyle = r() < 0.18 ? '#ba925599' : '#e4bc6bbf';
    g.fillRect(x, -1.2, 1.15, 2.1 + r() * 0.55);
  }
  for (let i = 0; i < L * bw / 3; i++) {
    g.fillStyle = r() < 0.5 ? '#1918182d' : '#dbccac29';
    g.fillRect(r() * L, r() * bw - half, 0.5 + r() ** 6 * 6, 0.5 + r());
  }
  for (const end of [0, L]) {
    g.save(); g.translate(end, 0); if (end) g.scale(-1, 1);
    const dust = g.createLinearGradient(0, 0, 40, 0);
    dust.addColorStop(0, '#c6ad81'); dust.addColorStop(1, '#b59c7000');
    g.fillStyle = dust; g.fillRect(0, -half, 40, bw);
    g.restore();
  }
}

function bridgeApron(bw, seed) {
  const r = rng(seed), c = mkCanvas(36, Math.ceil(bw + 12)), g = c.getContext('2d');
  for (let y = 0; y < c.height; y++) {
    const edge = Math.min(y, c.height - y - 1), reach = 30 + 3 * Math.sin(y * 0.23) + 3 * r();
    for (let x = 0; x < reach; x++) {
      g.globalAlpha = Math.min(1, edge / 3, (reach - x) / 21);
      g.fillStyle = r() < 0.8 ? '#c6ad81' : r() < 0.5 ? '#ab9063' : '#dfc79a';
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// Project the actual deck edges, including the vertical lift on the sloped sections.
// The sign of the cross-deck depth determines which rail occludes vehicles.
function raisedRail(B, near, K) {
  const side = viewDepth(-B.uy, B.ux) < 0 ? -1 : 1;
  const [dx, dy] = toView(B.ux, B.uy), [vx, vy] = toView(-B.uy * side, B.ux * side);
  const edge = (near ? 1 : -1) * B.bw / 2;
  const ox = Math.floor(Math.min(0, dx * B.L) + vx * edge) - 6;
  const oy = Math.floor(Math.min(0, dy * B.L) + vy * edge - B.top) - 14;
  const img = mkCanvas(Math.ceil(Math.abs(dx * B.L) + 12) * K, Math.ceil(Math.abs(dy * B.L) + B.top + 26) * K);
  img._k = K;
  bridgeGuard(img.getContext('2d'), (t, v) => [
    (dx * t + vx * v - ox) * K, (dy * t + vy * v - deckAt(B, t) - oy) * K
  ], near, B.L, B.bw / 2, K, BRIDGE_SLICE);
  return { img, ox, oy };
}

// Split the projected near rail once, along its longer screen axis. Each strip
// shares the bridge anchor for drawing, but sorts at its own point on the deck.
function raisedRailStrips(b, B, K) {
  const { img, ox, oy } = raisedRail(B, true, K);
  const [dx, dy] = toView(B.ux, B.uy), vertical = Math.abs(dy) > Math.abs(dx);
  const side = viewDepth(-B.uy, B.ux) < 0 ? -1 : 1, edge = side * (B.bw / 2 - 1.8);
  const vx = -B.uy * edge, vy = B.ux * edge, [ex, ey] = toView(vx, vy);
  const size = vertical ? img.height : img.width, forward = (vertical ? dy : dx) > 0;
  const strips = [], count = Math.ceil(B.L / (CELL / 2));
  let start = forward ? 0 : size;
  for (let i = 1; i <= count; i++) {
    const t = B.L * i / count;
    const cut = vertical ? dy * t + ey - deckAt(B, t) - 4 - oy : dx * t + ex - ox;
    const end = i === count ? (forward ? size : 0) : Math.round(cut * K);
    const lo = Math.min(start, end), len = Math.abs(end - start);
    start = end;
    if (!len) continue;
    const x = vertical ? 0 : lo, y = vertical ? lo : 0;
    const c = mkCanvas(vertical ? img.width : len, vertical ? len : img.height);
    c.getContext('2d').drawImage(img, x, y, c.width, c.height, 0, 0, c.width, c.height);
    c._k = K;
    // Include the overlap of a vehicle with its neighbouring strips on a
    // foreshortened span, without shifting the horizontal rail over the bank.
    const mid = t - B.L / (2 * count) + (vertical ? Math.sign(dy) * CELL : 0);
    strips.push({ kind: 'brail', at: b.a, x: b.a.x + B.ux * mid + vx, y: b.a.y + B.uy * mid + vy,
      sp: { img: c, ox: ox + x / K, oy: oy + y / K } });
  }
  return strips;
}

// The raised bridges (see bridgeGround): each bridge's geometry and deck picture, worked out once per battle (bridgeOf).
const bridgeInfo = new WeakMap();
function bridgeOf(b) {
  let B = bridgeInfo.get(b);
  if (B) return B;
  const dx = b.b.x - b.a.x, dy = b.b.y - b.a.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, bw = b.w;
  const m = MAPS[validMap(G.mapId)], concrete = m.bridge === 'concrete', snow = mapTheme(G.mapId) === 'snow';
  // Which ends come down onto land: a jetty (Heron Fen) ends out over the water, level, with no ramp down at that end.
  const onLand = (x, y) => G.terr[cellOfPos(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)))] !== 4;
  let landA = onLand(b.a.x - ux * 12, b.a.y - uy * 12), landB = onLand(b.b.x + ux * 12, b.b.y + uy * 12);
  if (!landA && !landB) landA = landB = true;
  B = { L, ux, uy, ang: Math.atan2(dy, dx), bw, concrete, top: bridgeTop(L), ramp: Math.min(BRIDGE_RAMP, L * (landA && landB ? 0.35 : 0.5)), landA, landB, pic: null,
        x0: Math.min(b.a.x, b.b.x) - bw - 30, y0: Math.min(b.a.y, b.b.y) - bw - 30, x1: Math.max(b.a.x, b.b.x) + bw + 30, y1: Math.max(b.a.y, b.b.y) + bw + 30 };
  if (typeof document !== 'undefined') {
    const K = 2, c = mkCanvas(Math.ceil(L * K), Math.ceil((bw + 4) * K)), g = c.getContext('2d');
    g.scale(K, K); g.translate(0, bw / 2 + 2);
    if (m.raisedGuardrails) {
      const seed = groundSeed(G) ^ Math.round(b.a.x * 13 + b.a.y * 29);
      asphaltDeck(g, L, bw, seed);
      B.apron = bridgeApron(bw, seed);
      B.far = raisedRail(B, false, K);
      B.near = raisedRailStrips(b, B, K);
    } else if (concrete) concreteDeck(g, L, bw, groundSeed(G), snow);
    else timberDeck(g, L, bw);
    B.pic = c; B.K = K;
  }
  bridgeInfo.set(b, B);
  return B;
}
// How high the deck stands t px along a bridge (view px): rising off each abutment, level over the middle.
function deckAt(B, t) {
  const e = Math.max(0, Math.min(1, Math.min(B.landA ? t : Infinity, B.landB ? B.L - t : Infinity) / B.ramp));
  return B.top * e * e * (3 - 2 * e);
}
// The deck's height under a world point (0 off every bridge, and on a span that is down): what land units on it are lifted by.
// V12 Phase 1C: a map with the V11 modular HD bridge (Copper Bluffs, tpack.js) draws its own flat deck; the released game's raised
// deck (drawBridges) and the lift of units on it stand aside there, unless that bridge is off (?v11bridge=0) or failed to load.
const v11BridgeOwns = () => typeof tpackV11BridgeFor === 'function' && !!G && tpackV11BridgeFor(G.mapId) && !(typeof V11B_FAIL !== 'undefined' && V11B_FAIL);
function deckLift(x, y) {
  if (!G || !G.bridges || !G.bridges.length || v11BridgeOwns()) return 0;
  const c = cellOfPos(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)));
  if (G.terr[c] !== 5 || (G.ford && G.ford[c])) return 0;
  let best = 0;
  for (const b of G.bridges) {
    const B = bridgeOf(b), px = x - b.a.x, py = y - b.a.y, t = px * B.ux + py * B.uy, v = -px * B.uy + py * B.ux;
    if (t < -4 || t > B.L + 4 || Math.abs(v) > B.bw / 2 + CELL) continue;
    best = Math.max(best, deckAt(B, Math.max(0, Math.min(B.L, t))));
  }
  return best;
}
// The two ends of a sloping far edge sort at different depths. Only objects
// between those depths need a side test. Keep each side in painter's order,
// with the whole road and far rail between them (no seams across the ramps).
function insertBridgeDeck(ground, deck, posOf) {
  const { b, B } = deck, cross = viewDepth(-B.uy, B.ux), side = cross < 0 ? -1 : 1;
  const offset = Math.abs(cross) * B.bw / 2;
  const a = viewDepth(b.a.x, b.a.y) - offset, z = viewDepth(b.b.x, b.b.y) - offset;
  const lo = Math.min(a, z), hi = Math.max(a, z);
  let i = 0;
  while (i < ground.length && ground[i]._key < lo) i++;
  const front = [];
  let write = i;
  for (; i < ground.length && ground[i]._key <= hi; i++) {
    const e = ground[i], p = posOf(e);
    const across = ((p.y - b.a.y) * B.ux - (p.x - b.a.x) * B.uy) * side;
    if (across < -B.bw / 2) ground[write++] = e;
    else front.push(e);
  }
  deck._key = lo;
  ground.splice(write, front.length, deck, ...front);
}

// Every bridge in view (x0..x1, y0..y1 world px), raised: its piers or piles first, then the deck's edge, then its top in slices
// each lifted to its height. In the ground plane (like a destroyed span's ruin), so both renderers draw it; called by ui.js draw
// after ships pass underneath. Raised guardrails defer the road and far rail to the sorted list.
const BRIDGE_SLICE = 4;
function drawBridges(g, x0, y0, x1, y1, ground) {
  if (!G || !G.bridges || !G.bridges.length || v11BridgeOwns()) return;
  const LV = fromView(0, -1), up = g.upright, decks = [];
  g.upright = false;
  const quad = (pts, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fill(); };
  try {
    // (each bridge the same every frame while its spans stand: gl.js R.keep puts in the same quads again)
    const spans = (G.spans || []).map((s) => (spanView(s).alive ? 1 : 0)).join('');   // (R3: as the player knows them, world.js spanView)
    for (const b of G.bridges) {
      const B = bridgeOf(b);
      if (!B.pic || B.x1 < x0 || B.x0 > x1 || B.y1 < y0 || B.y0 > y1) continue;
      const key = spans + ':' + (B.pic._kid || (B.pic._kid = ++bridgeKid));
      const paint = (owner, topOnly) => {
        if (typeof GLR === 'object' && GLR.keep) GLR.keep(g, owner, key, () => oneBridge(b, B, topOnly));
        else oneBridge(b, B, topOnly);
      };
      paint(B, false);
      if (B.near) {
        for (const strip of B.near) ground.push(strip);
        decks.push({ kind: 'bdeck', b, B, draw: () => paint(B.far, true) });
      }
    }
  } finally { g.upright = up; }
  return decks;
  function oneBridge(b, B, topOnly) {
    const at = (t, v, h) => [b.a.x + B.ux * t - B.uy * v + LV[0] * h, b.a.y + B.uy * t + B.ux * v + LV[1] * h];
    const standing = (t) => { const p = at(t, 0, 0), c = cellOfPos(Math.max(0, Math.min(WORLD - 1, p[0])), Math.max(0, Math.min(WORLD - 1, p[1]))); return terrView(c) !== 4; };   // (not over a span that is down; R3: as the player knows it)
    const hw = B.bw / 2;
    if (!topOnly) {
      // Piers (concrete: a slab across the deck, two faces) or bents of piles (timber), from the water up to the deck's underside, where
      // world.js bridgePiers puts them (ships sail between them, not through).
      for (const t0 of bridgePiers(b)) {
        const h = deckAt(B, t0) - BRIDGE_EDGE;
        if (h < 1.5) continue;
        if (B.concrete) {
          const v0 = -hw - 2, v1 = hw + 2, d = 8, t = t0 - d / 2;
          quad([at(t, v0, 0), at(t, v1, 0), at(t, v1, h), at(t, v0, h)], '#5a5c60');
          quad([at(t + d, v0, 0), at(t + d, v1, 0), at(t + d, v1, h), at(t + d, v0, h)], '#46484c');
          quad([at(t, v1, 0), at(t + d, v1, 0), at(t + d, v1, h), at(t, v1, h)], '#6c6e72');
          quad([at(t, v0, 0), at(t + d, v0, 0), at(t + d, v0, h), at(t, v0, h)], '#6c6e72');
          quad([at(t - 1, v0 - 1, 0), at(t + d + 1, v0 - 1, 0), at(t + d + 1, v1 + 1, 0), at(t - 1, v1 + 1, 0)], 'rgba(220,232,238,0.35)');   // a ring of foam at the waterline
        } else {
          for (const t of [t0 - 3.5, t0 + 0.9]) for (const v of [-hw - 0.5, 0, hw + 0.5]) {
            quad([at(t, v - 1.2, 0), at(t + 2.6, v - 1.2, 0), at(t + 2.6, v - 1.2, h), at(t, v - 1.2, h)], '#2e2418');
            quad([at(t, v + 1.2, 0), at(t + 2.6, v + 1.2, 0), at(t + 2.6, v + 1.2, h), at(t, v + 1.2, h)], '#3b2e1f');
          }
          quad([at(t0 - 2.5, -hw - 0.5, h * 0.3), at(t0 - 1, -hw - 0.5, h * 0.3), at(t0 - 1, hw + 0.5, h * 0.8), at(t0 - 2.5, hw + 0.5, h * 0.8)], '#31261a');   // cross braces
          quad([at(t0 + 1, -hw - 0.5, h * 0.8), at(t0 + 2.5, -hw - 0.5, h * 0.8), at(t0 + 2.5, hw + 0.5, h * 0.3), at(t0 + 1, hw + 0.5, h * 0.3)], '#31261a');
          quad([at(t0 - 4, -hw - 1.5, 0), at(t0 + 4, -hw - 1.5, 0), at(t0 + 4, hw + 1.5, 0), at(t0 - 4, hw + 1.5, 0)], 'rgba(220,232,238,0.25)');
        }
      }
      // The deck's edge, both sides, a slice at a time (the far side is mostly covered by the top).
      const edge = B.concrete ? ['#55575b', '#6a6c70'] : ['#3a2d1d', '#4a3a26'];
      for (let t = 0; t < B.L; t += BRIDGE_SLICE) {
        const t1 = Math.min(B.L, t + BRIDGE_SLICE), h0 = deckAt(B, t), h1 = deckAt(B, t1);
        if (h0 + h1 < 0.5 || !standing((t + t1) / 2)) continue;
        for (const [v, col] of [[-hw - 1, edge[1]], [hw + 1, edge[0]]]) quad([at(t, v, h0), at(t1 + 0.4, v, h1), at(t1 + 0.4, v, Math.max(0, h1 - BRIDGE_EDGE)), at(t, v, Math.max(0, h0 - BRIDGE_EDGE))], col);
      }
      if (B.apron) {
        for (const end of [b.a, b.b]) {
          const m = g.getTransform();
          g.translate(end.x, end.y); g.rotate(B.ang + (end === b.a ? Math.PI : 0));
          g.drawImage(B.apron, -1, -B.apron.height / 2);
          g.setTransform(m);
        }
      }
    }
    if (topOnly || !B.far) {
      // The top, in slices each overlapping the next by 2 px, the higher drawn last (on a ramp, no gap shows between two heights).
      const sl = [];
      for (let t = 0; t < B.L; t += BRIDGE_SLICE) { const w = Math.min(BRIDGE_SLICE, B.L - t); if (standing(t + w / 2)) sl.push([t, w, deckAt(B, t + w / 2)]); }
      sl.sort((p, q) => p[2] - q[2]);
      for (const [t, w, h] of sl) {
        const m = g.getTransform(), a0 = Math.max(0, t - 1), a1 = Math.min(B.L, t + w + 1);
        if (B.apron) {
          // Map each slice to both endpoint heights. On the lower ramps the
          // height change between horizontal steps exceeded their overlap.
          const h0 = deckAt(B, t), slope = (deckAt(B, t + w) - h0) / w;
          const lift = h0 - slope * t;
          g.transform(B.ux + LV[0] * slope, B.uy + LV[1] * slope, -B.uy, B.ux,
            b.a.x + LV[0] * lift, b.a.y + LV[1] * lift);
        } else {
          g.translate(b.a.x + LV[0] * h, b.a.y + LV[1] * h); g.rotate(B.ang);
        }
        g.drawImage(B.pic, a0 * B.K, 0, (a1 - a0) * B.K, B.pic.height, a0, -hw - 2, a1 - a0, B.bw + 4);
        g.setTransform(m);
      }
      if (B.far) { g.upright = true; blit(g, B.far, b.a.x, b.a.y, false); g.upright = false; }
    }
  }
}
let bridgeKid = 0;
// Whether a ship is under a bridge now (a deck cell within its length, and the deck's height, of it). ui.js draw takes such a ship
// out of the sorted list and draws it with the ground, then the raised bridges over it (drawBridges), then everything else as
// usual, so a tank on the bridge still stands on top.
function decksOver(u) {
  if (!G.bridges || !G.bridges.length || typeof document === 'undefined') return null;
  const R = u.def.size.len / 2 + 4 + 16, cx0 = Math.floor((u.x - R) / CELL), cx1 = Math.floor((u.x + R) / CELL), cy0 = Math.floor((u.y - R) / CELL), cy1 = Math.floor((u.y + R) / CELL);
  let under = false;
  for (let y = cy0; y <= cy1 && !under; y++) for (let x = cx0; x <= cx1; x++) {
    if (!inMap(x, y)) continue;
    const c = idx(x, y);
    if (G.terr[c] === 5 && !(G.ford && G.ford[c])) { under = true; break; }
  }
  return under;
}
// A ship under way: a white V of foam spreading from its stern and a bow wave, drawn on the water under it (looks only).
function shipWake(g, u, t) {
  const L = u.def.size.len / 2, c = Math.cos(u.face), s = Math.sin(u.face), a = g.globalAlpha;
  for (let k = 0; k < 7; k++) {
    const back = L - 2 + k * 3.2, side = 1 + k * 1.1, fade = 1 - k / 7, wob = Math.sin(t * 9 + k * 1.7 + u.id) * 0.6;
    for (const sd of [-1, 1]) {
      g.globalAlpha = a * 0.55 * fade;
      g.fillStyle = k < 2 ? '#f2f6f6' : '#d8e6ea';
      g.fillRect(Math.round(u.x - c * back - s * sd * (side + wob)), Math.round(u.y - s * back + c * sd * (side + wob)), k < 3 ? 2 : 1, 1);
    }
  }
  g.globalAlpha = a * 0.6; g.fillStyle = '#eef4f4';
  for (const sd of [-1, 1]) g.fillRect(Math.round(u.x + c * (L - 1) - s * sd * 2.5), Math.round(u.y + s * (L - 1) + c * sd * 2.5), 2, 1);
  g.globalAlpha = a;
}
function drawUnit(g, u, t) {
  const ek = u.outT == null ? 1 : (G.t - u.outT) / (u.outD || EMERGE);
  if (!(ek >= 0 && ek < 1)) return drawUnitBody(g, u, t);
  const x = u.x, y = u.y, e = u.outD ? ek : ek * (2 - ek), a = g.globalAlpha, mv = u.moving, an = u.anim;   // (outD: coming down a Transport's ramp, at a walk)
  u.x = u.outX + (x - u.outX) * e; u.y = u.outY + (y - u.outY) * e;
  if (u.outD) { u.moving = true; u.anim = ek * Math.hypot(x - u.outX, y - u.outY); }
  g.globalAlpha = a * (u.outD ? Math.min(1, 0.4 + ek * 3) : Math.min(1, 0.25 + ek * 1.5));
  try { drawUnitBody(g, u, t); } finally { u.x = x; u.y = y; u.moving = mv; u.anim = an; g.globalAlpha = a; }
}
// A unit walking up a Transport's ramp (world.js climbIn): drawn walking from where it stood to the ramp, fading into the hold.
const boardFakes = new WeakMap();
function drawBoarding(g, fx) {
  const d = UNIT_DEFS[fx.ut];
  if (!d || !G.teams[fx.team]) return;
  let u = boardFakes.get(fx);
  const L = Math.hypot(fx.x - fx.x0, fx.y - fx.y0), face = Math.atan2(fx.y - fx.y0, fx.x - fx.x0);
  if (!u) boardFakes.set(fx, u = { id: -1, kind: 'unit', type: fx.ut, def: d, cls: d.cls, team: fx.team, faction: fx.faction, face, tface: face, hp: 1, maxHp: 1, alive: true, moving: true, anim: 0, fireT: 0, x: 0, y: 0 });
  const k = Math.max(0, Math.min(1, fx.t / fx.life));
  u.x = fx.x0 + (fx.x - fx.x0) * k; u.y = fx.y0 + (fx.y - fx.y0) * k; u.anim = k * L;
  const a = g.globalAlpha;
  g.globalAlpha = a * (k < 0.75 ? 1 : Math.max(0, 1 - (k - 0.75) / 0.25));
  try { drawUnitBody(g, u, G.t); } finally { g.globalAlpha = a; }
}
function drawUnitBody(g, u, t) {
  const P = UNITVIS.P, glOn = typeof GLR !== 'undefined' && GLR.on && !GLR.paused, gl = glOn && GLR.ufxOk;
  blitOutline = unitOutlineCol(u);   // (B, the old outline pictures: only with ?outline= in the address; never a fallback)
  infK = gl ? P.inf : 1;
  blitFx = gl && (P.lum !== 1 || P.sat || P.tlum || P.night || P.edge) ? UNITVIS.fxFor(u.team, P.edge > 0 && !(u.def.sub && !u.exposed)) : null;
  if (gl && !blitFx && P.inf !== 1 && u.cls === 'inf') blitFx = UNITVIS.fxFor(u.team, false);   // (sharp sampling only: blit adds it)
  blitEll = P.ell && gl ? u : null;   // (blit draws it with the unit's first picture, the body)
  // gl.js units2x (motion test prototype): the unit's pictures, shadow and ring go on its finer layer, placed on its grid.
  const u2 = gl && GLR.u2 > 1, rs0 = FRAME_RS;
  if (u2) { GLR.u2on = true; FRAME_RS = GLR.u2; }
  if (gl && GLR.subpixel) GLR.unitSubpixel = u.cls !== 'air' && !(u.chute > 0);
  try { drawUnitBody1(g, u, t); } finally { blitOutline = null; blitFx = null; blitEll = null; if (gl && GLR.subpixel) GLR.unitSubpixel = false; if (u2) { GLR.u2on = false; FRAME_RS = rs0; } }
}
function drawUnitBody1(g, u, t) {
  drawVar = G.teams[u.team].variant | 0;
  const pal = palFor(u.faction);
  if (u.cls === 'inf') {
    if (u.chute > 0) { drawChute(g, u, pal, t); return; }
    if (u.type === 'sigop' && u.sig && u.sig.st !== 'off' && !u.moving) blit(g, sprite('SIGT' + (u.sig.st === 'on' ? 1 : 0), () => sigTerminalModel(u.sig.st === 'on'), 0, 0), u.x + 6, u.y + 3);   // (round 17: its field terminal)
    if (u.def.setup) {   // the MG Team: carrying the gun, setting it up (or packing it), or set up on its mount
      const st = u.setup || 0, frame = st >= 1 ? 5 : st > 0 ? 4 : u.moving ? WALK[Math.floor(u.anim / 2.5) % 4] : 0;
      const rk = u.fireT > 0 && st >= 1 ? 0.6 : 0;
      blit(g, infSprite(u, pal, frame), u.x - Math.cos(u.face) * rk, u.y - Math.sin(u.face) * rk - (frame === 12 || frame === 13 ? 1 : 0));
      if (u.fireT > 0 && st >= 1) { const r = (u.faction === 'soviets' ? 21 : 19) * INF_SCALE * infK; flash(g, ...liftPt(u.x + Math.cos(u.face) * r, u.y + Math.sin(u.face) * r, 8 * INF_SCALE), 1); }
      return;
    }
    // As in Red Alert: a four-pose walk, the weapon brought up to the shoulder to shoot (and held
    // there a moment), dropping prone under fire through a crouch, crawling, and getting up again.
    const ty = u.def.look || u.type;   // (a Rebel type drawn as an existing figure)
    const prone = u.stance === 'prone', gun = ty !== 'rocket' && u.type !== 'grenadier' && u.type !== 'pilot' && u.type !== 'technician' && u.type !== 'engineer' && u.type !== 'flamer';
    let a = INF_ANIM.get(u);
    if (!a) INF_ANIM.set(u, a = { prone, at: -9, aim: -9 });
    if (a.prone !== prone) { a.prone = prone; a.at = t; }
    if (u.fireT > 0) a.aim = t;
    const change = t - a.at < 0.16 && t >= a.at;
    let frame = change ? 4 : prone ? (u.moving ? 14 + (Math.floor(u.anim / 3) % 2) : 5)
      : u.type === 'grenadier' && u.fireT > 0.12 ? 3
      : u.moving ? WALK[Math.floor(u.anim / 2.5) % 4]
      : gun && t - a.aim < 0.7 && t >= a.aim ? 7 : 0;
    const stance = change ? 'crouch' : prone && 'prone';
    const idle = idlePose(u, t);
    if (idle) { frame = idle.frame; if (idle.turn) u = { type: u.type, faction: u.faction, face: u.face + idle.turn, x: u.x, y: u.y }; }
    if (u.aaUntil > G.t && frame === 0 && ty === 'rocket') frame = 11;   // firing the RedEye at an aircraft
    // The kick of the shot, and the bob of the walk as one foot passes the other.
    const rk = u.fireT > 0 && (frame === 7 || frame === 5 || (frame === 0 && ty === 'rocket')) ? Math.min(1, u.fireT / 0.1) * 1.5 * INF_SCALE : 0;
    blit(g, infSprite(u, pal, frame), u.x - Math.cos(u.face) * rk, u.y - Math.sin(u.face) * rk - (frame === 12 || frame === 13 ? 1 : 0));
    const ik = INF_SCALE * infK;   // (the muzzle where the larger picture's gun is)
    const mh = (frame === 11 ? 20 : frame === 7 ? 13 : stance === 'prone' ? 2 : stance === 'crouch' ? 6 : 11) * ik, mr = (frame === 7 && u.type === 'sniper' ? 18 : frame === 11 || frame === 7 ? 13 : stance === 'prone' ? 12 : 10) * ik;
    if (u.fireT > 0 && u.type !== 'flamer') flash(g, ...liftPt(u.x + Math.cos(u.face) * mr, u.y + Math.sin(u.face) * mr, mh), 1);
    return;
  }
  if (u.cls === 'air') {
    const alt = u.alt || 0, hgt = alt / VK, s = hullSprite(u, pal);
    const dz = u.type === 'cvjet' && hgt < UNIT_DEFS.cvship.size.tz + 1 ? UNIT_DEFS.cvship.size.tz : 0;   // (on a carrier's deck: its shadow falls on the deck)
    const [gx, gy] = dz ? liftPt(u.x, u.y, dz * VK) : [u.x, u.y];
    const [shx, shy] = fromView((hgt - dz) * SHADOW_DX, (hgt - dz) * SHADOW_DY * VIEW.F), [ux, uy] = liftPt(u.x, u.y, alt);   // (the shadow falls away from the sun, which is fixed to the camera)
    if (s.sh) { g.globalAlpha = 0.38; g.drawImage(s.sh, Math.round(gx + shx + s.sox), Math.round(gy + shy + s.soy)); g.globalAlpha = 1; }
    blit(g, s, ux, uy, false);
    if (u.def.fly === 'heli') {
      // The rotor turns faster than any screen can show, so each frame it advances as far as it
      // can without seeming to run backwards (under half the gap between blades, whatever the
      // frame rate) and the blur of the arc it swept fills in the rest.
      const five = u.type === 'hind' || u.type === 'comanche', flying = alt > 1;
      const dtf = u.rotT === undefined ? 0 : Math.min(0.1, Math.max(0, t - u.rotT));
      // Each rotor: [distance forward of the middle, hub height, radius, blades, turning way]. The Chinook's two turn opposite ways.
      const rotors = ROTORS[u.type] || [[0, u.type === 'comanche' ? 12 : five ? 10 : 9, u.type === 'hind' ? 15 : 13, five ? 5 : 4, 1]];
      const adv = Math.min((flying ? 80 : 6) * dtf, Math.PI * 2 / Math.max(...rotors.map((r) => r[3])) * 0.42);
      u.rotT = t; u.rotA = (u.rotA === undefined ? u.id : u.rotA) + adv;
      let rx, ry;
      for (const [fwd, hz, R, n, way] of rotors) {
        const gap = Math.PI * 2 / n, step = adv * way;
        [rx, ry] = liftPt(u.x + Math.cos(u.face) * fwd, u.y + Math.sin(u.face) * fwd, alt + hz * VK);
        g.fillStyle = flying ? 'rgba(40,40,36,0.26)' : 'rgba(0,0,0,0)';
        g.beginPath(); g.ellipse(rx, ry, R, R * 0.92, 0, 0, 7); g.fill();
        g.lineWidth = 1.2;
        const trails = flying ? 4 : 1;
        for (let c = trails - 1; c >= 0; c--) {
          g.strokeStyle = `rgba(28,28,24,${c ? 0.32 * (1 - c / trails) : 0.85})`;
          g.beginPath();
          for (let k = 0; k < n; k++) {
            const a = u.rotA * way - c * step / trails * 1.6 + k * gap;
            g.moveTo(rx, ry); g.lineTo(rx + Math.cos(a) * R, ry + Math.sin(a) * R * 0.92);
          }
          g.stroke();
        }
      }
      if (u.def.lift) cargoPips(g, u);
      if (u.type === 'heli') {   // the Longbow radar dome on top of the mast
        g.fillStyle = '#4c5149'; g.beginPath(); g.ellipse(rx, ry - 1.5, 2.6, 1.9, 0, 0, 7); g.fill();
        g.fillStyle = '#6b7166'; g.beginPath(); g.ellipse(rx - 0.5, ry - 2.1, 1.4, 0.9, 0, 0, 7); g.fill();
      }
    } else if (u.moving && u.def.type !== 'transport') {   // (the paratrooper transports have propellers: no jet flame)
      const back = u.type === 'cvjet' ? 9 : 15, [bx, by] = liftPt(u.x - Math.cos(u.face) * back, u.y - Math.sin(u.face) * back, alt + 2);   // behind the tail, at the jet's height
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,210,110,0.9)' : 'rgba(255,140,50,0.9)';
      g.beginPath(); g.arc(bx, by, 1.6, 0, 7); g.fill();
    }
    if (u.fireT > 0) flash(g, ...liftPt(u.x + Math.cos(u.face) * 10, u.y + Math.sin(u.face) * 10, alt), 2);
    // Parked: ammunition pips fill up as the ground crew rearms it.
    // Repairs under way: the same blinking green cross as structures.
    // Both drawn standing up at the aircraft's spot (standAt): on the turned view a row of pixels laid out in world
    // coordinates would run off along the diagonal while its backing stayed level (a stray black bar).
    if (u.repairing && Math.floor(t * 3) % 2) standAt(g, u.x, u.y, 0, () => {
      const cx = Math.round(u.x), cy = Math.round(u.y - 14);
      g.fillStyle = '#000'; g.fillRect(cx - 4, cy - 4, 9, 9);
      g.fillStyle = '#3ed04a'; g.fillRect(cx - 3, cy - 1, 7, 3); g.fillRect(cx - 1, cy - 3, 3, 7);
    });
    // Yellow: main weapon, blue: air-to-air missiles, grey: gun runs. A load of more than 6 (the Comanche's 15 gun
    // bursts) is a gauge 6 pips long, filled in proportion.
    if (u.as === 'landed' && u.def.weapon) standAt(g, u.x, u.y, 0, () => {
      const loads = [[u.def.weapon.ammo, u.ammo, '#e8c64a'], [u.def.weapon2 ? u.def.weapon2.ammo : 0, u.aam || 0, '#9cc8ff'], [u.def.gun ? u.def.gun.runs : 0, u.guns || 0, '#b8b6aa']].filter((l) => l[0] > 0);
      const len = (l) => Math.min(6, l[0]) * 3;
      const w = loads.reduce((s, l) => s + len(l), 0) + (loads.length - 1), x0 = Math.round(u.x - w / 2), y0 = Math.round(u.y + 9);
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x0 - 1, y0 - 1, w + 1, 4);
      let x = x0;
      for (const [max, have, col] of loads) {
        if (max <= 6) for (let j = 0; j < max; j++) { g.fillStyle = j < have ? col : '#4a4436'; g.fillRect(x + j * 3, y0, 2, 2); }
        else { const full = Math.round((len([max]) - 1) * Math.max(0, have) / max); g.fillStyle = '#4a4436'; g.fillRect(x, y0, len([max]) - 1, 2); g.fillStyle = col; g.fillRect(x, y0, full, 2); }
        x += len([max]) + 1;
      }
    });
    return;
  }
  // A tank gun firing kicks the turret back along the barrel (recoil); the hull stays put.
  const rk = u.def.weapon && u.def.weapon.proj === 'shell' && !isAirborne(u) ? recoil(u) : 0;
  const kick = rk * (u.type === 'mammoth' || u.type === 'htank' ? 2 : 1.6);
  const ship = u.def.draw === 'ship', a0 = g.globalAlpha;
  if (ship) {
    if (u.moving) shipWake(g, u, t);
    if (u.def.sub && !u.exposed) g.globalAlpha = a0 * 0.4;   // submerged: your own side sees its outline under the water (the enemy nothing)
  }
  const hullAt = blit(g, hullSprite(u, pal), u.x, u.y, ship && u.def.sub && !u.exposed ? false : undefined);
  const ts = turretSprite(u, pal);
  if (ts) {
    const z = turretZ(u.def) * VK, off = ship ? u.def.size.fwd || 0 : turretOff(u.def);
    const [lx, ly] = liftPt(u.x, u.y, z), tx = lx + Math.cos(u.face) * off - Math.cos(u.tface) * kick, ty = ly + Math.sin(u.face) * off - Math.sin(u.tface) * kick * 0.6;
    const fx0 = blitFx; if (fx0) blitFx = UNITVIS.fxFor(u.team, false);   // (no edge round the turret: it would be drawn over the hull)
    blit(g, ts, tx, ty, false, hullAt);
    blitFx = fx0;   // (a whole-pixel offset from the hull: the turret stays put on it as the tank moves)
    if (u.fireT > 0) {
      const len = u.def.size.tur ? u.def.size.tur + u.def.size.barrel : 8;
      const side = u.def.weapon && u.def.weapon.stagger && u.barrel ? u.barrel * 1.6 : 0;   // a staggered twin gun: at the barrel that fired
      flash(g, tx + Math.cos(u.tface) * len + Math.sin(u.tface) * side, ty + Math.sin(u.tface) * len - Math.cos(u.tface) * side - 1.5, u.def.draw === 'jeep' || u.def.draw === 'pickup' || u.def.draw === 'apc' ? 1 : 2);
    }
  }
  g.globalAlpha = a0;
  if (u.def.apc || u.def.ferry) cargoPips(g, u);
  // On a Service Depot's pad: the blinking green cross, and sparks from the work.
  if (u.repairing) {
    if (Math.floor(t * 3) % 2) {
      const cx = Math.round(u.x), cy = Math.round(u.y - 16);
      g.fillStyle = '#000'; g.fillRect(cx - 4, cy - 4, 9, 9);
      g.fillStyle = '#3ed04a'; g.fillRect(cx - 3, cy - 1, 7, 3); g.fillRect(cx - 1, cy - 3, 3, 7);
    }
    if (Math.random() < 0.3) { g.fillStyle = Math.random() < 0.5 ? '#fff6c0' : '#ffb84a'; g.fillRect(Math.round(u.x + (Math.random() - 0.5) * 14), Math.round(u.y - 4 - Math.random() * 8), 1, 1); }
  }
}

// Paratrooper on the way down: shadow on the ground, swaying canopy above.
// Parachutes: the canopy with its lines and the shadow are pictures made once (chutePics), drawn as images. As paths
// (ellipses, strokes) every one was cut out of WebGL's 2D layer and uploaded each frame: 20 troopers in the air cost
// ~50 ms a frame (owner's match 3adc0dcf: 29-34 ms frames in units during drops).
let chutePicsC = null;
function chutePics() {
  if (chutePicsC) return chutePicsC;
  // Canopy: drawn as before about (x, cy) = (12, 8) in its picture; the lines run down to y - 18 = cy + 13.
  const can = mkCanvas(24, 23), c = can.getContext('2d'), x = 12, cy = 8, y = cy + 31;
  c.strokeStyle = '#2a2620'; c.lineWidth = 0.8;
  c.beginPath();
  for (const dx of [-9, -4, 4, 9]) { c.moveTo(x + dx, cy + 1); c.lineTo(x + dx * 0.15, y - 18); }
  c.stroke();
  c.fillStyle = '#d9d2bc';
  c.beginPath(); c.ellipse(x, cy, 10, 7, 0, Math.PI, 0); c.fill();
  c.fillStyle = '#a69d82';
  c.beginPath(); c.ellipse(x, cy, 10, 2, 0, 0, Math.PI); c.fill();
  c.fillRect(x - 1, cy - 7, 2, 7);
  // Shadow: an ellipse 12 x 6 (x INF_SCALE) on the ground, at 4 px a unit so it stays round when zoomed in.
  const Q = 4, sw = Math.ceil(12 * INF_SCALE * Q), sh = Math.ceil(6 * INF_SCALE * Q), sc = mkCanvas(sw, sh), s2 = sc.getContext('2d');
  s2.fillStyle = 'rgba(0,0,0,0.25)'; s2.beginPath(); s2.ellipse(sw / 2, sh / 2, sw / 2, sh / 2, 0, 0, 7); s2.fill();
  return (chutePicsC = { can, cx: x, cy, shadow: sc, sw: sw / Q, sh: sh / Q });
}
function drawChute(g, u, pal, t) {
  const h = u.chute * 26, sway = Math.sin(t * 2.4 + u.id) * 2, [wx, wy] = liftPt(u.x, u.y, h), P = chutePics();
  { const up = g.upright; g.upright = false; g.drawImage(P.shadow, u.x - P.sw / 2, u.y - P.sh / 2, P.sw, P.sh); g.upright = up; }   // (flat on the ground, as the path was)
  blit(g, infSprite(u, pal, 0), wx + sway, wy);
  // The canopy and lines, upright on the screen above him (the iso view: drawn in screen pixels from his spot).
  const m = g.getTransform(), x = Math.round(m.a * wx + m.c * wy + m.e) + sway, y = Math.round(m.b * wx + m.d * wy + m.f);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); const up = g.upright; g.upright = false;
  g.drawImage(P.can, x - P.cx, y - 31 - P.cy);
  g.upright = up; g.restore();
}

// A green pip for each soldier aboard a transport or APC (own alliance only).
function cargoPips(g, u) {
  if (!u.cargo || !u.cargo.length || !alliedSides(u.team, G.me)) return;
  standAt(g, u.x, u.y, 0, () => {
    const n = u.def.carry, x0 = Math.round(u.x - n * 1.5), y0 = Math.round(u.y + 12);
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x0 - 1, y0 - 1, n * 3 + 1, 4);
    for (let j = 0; j < n; j++) { g.fillStyle = j < u.cargo.length ? '#7ee06a' : '#4a4436'; g.fillRect(x0 + j * 3, y0, 2, 2); }
  });
}
// Burnt-out wreck: the same model with charred paint.
function drawHusk(g, fx) {
  const fake = { def: fx.def, face: fx.face, tface: fx.tface, load: 0 };
  g.globalAlpha = Math.min(1, (1 - fx.t / fx.life) * 4);
  blit(g, hullSprite(fake, BURNT), fx.x, fx.y);
  const ts = turretSprite(fake, BURNT);
  if (ts) blit(g, ts, ...liftPt(fx.x, fx.y, turretZ(fx.def) * VK), false);
  g.globalAlpha = 1;
}

// Camouflage: the colour of the ground a structure was built on, taken from the terrain map (the
// picture under it is already covered by the building's dirt pad). Grass and dirt mix by how much
// dirt is around, in a few steps so only a handful of sprite variants are ever built.
const groundMemo = new WeakMap();
function groundColour(b) {
  let c = groundMemo.get(b);
  if (c !== undefined) return c;
  let f = 0, w = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = b.cx + dx, y = b.cy + dy, k = dx || dy ? 1 : 3;
    if (inMap(x, y)) { w += k; if (G.terr[idx(x, y)] === 1) f += k; }
  }
  const t = Math.round((w ? f / w : 0) * 4) / 4, GR = snowy() ? [196, 205, 218] : [50, 64, 38], EA = snowy() ? [128, 124, 120] : [92, 78, 55];
  c = (Math.round(GR[0] + (EA[0] - GR[0]) * t) << 16) | (Math.round(GR[1] + (EA[1] - GR[1]) * t) << 8) | Math.round(GR[2] + (EA[2] - GR[2]) * t);
  groundMemo.set(b, c);
  return c;
}
// ---------------------------------------------------------------------------
// Turning parts (models.js SPINNERS): the Soviet radar's dish. Looks only: the angle is kept here by building id, never on the building.
// ---------------------------------------------------------------------------
const DISH_SPEED = 0.9;   // radians a second (one turn in about 7 s)
const dishAngles = new Map();   // building id -> { a, t }
function dishAngle(b, stage) {
  let d = dishAngles.get(b.id);
  if (!d) {
    if (dishAngles.size > 64) for (const id of dishAngles.keys()) if (!G.byId.has(id)) dishAngles.delete(id);
    d = { a: b.id * 1.7, t: G.t }; dishAngles.set(b.id, d);
  }
  const low = typeof lowSeen === 'function' ? lowSeen(b.team, G.me) : G.teams[b.team] && G.teams[b.team].low;   // (R4: an enemy's as last seen)
  if (!(stage >= 2 || low)) d.a += DISH_SPEED * Math.max(0, Math.min(0.25, G.t - d.t));
  d.t = G.t;
  return d.a;
}

// ---------------------------------------------------------------------------
// The Construction Yard's tower crane (models.js SPINNERS.cy, CRANE_HOOK). Looks only, kept here by building id: when its side
// places a structure within CRANE_REACH, the jib swings round to it (the jib points along -x, so angle 0 is its rest), the hook
// runs down while the structure goes up, then comes up and the jib swings home. Worked out on each phone from what it sees.
// ---------------------------------------------------------------------------
const CRANE_SPEED = 2.4, CRANE_REACH = 16 * CELL, CRANE_HOLD = 2, CRANE_HOOK_SPEED = 40;   // rad/s, px, s, voxels a second
const craneStates = new Map();   // building id -> { a, hook, t, aim, until, busy }
function craneState(b, px, py, stage) {
  let c = craneStates.get(b.id);
  const rest = CRANE_HOOK[b.faction][1];
  if (!c) {
    if (craneStates.size > 64) for (const id of craneStates.keys()) if (!G.byId.has(id)) craneStates.delete(id);
    c = { a: 0, hook: rest, t: G.t, aim: 0, until: -1, busy: false }; craneStates.set(b.id, c);
  }
  const dt = Math.max(0, Math.min(0.25, G.t - c.t)); c.t = G.t;
  if (stage >= 2) return c;   // wrecked: it stands still
  // The newest structure of this side going up within reach.
  let best = null;
  for (const e of G.entities) {
    if (e.kind !== 'bld' || e === b || !e.alive || e.team !== b.team || !(e.buildT < 1) || e.sellT > 0) continue;
    const ex = (e.cx + e.w / 2) * CELL, ey = (e.cy + e.h / 2) * CELL;
    if ((ex - px) ** 2 + (ey - py) ** 2 > CRANE_REACH * CRANE_REACH || (best && e.id < best.id)) continue;
    best = e; c.tx = ex; c.ty = ey;
  }
  if (best) { c.aim = Math.atan2(c.ty - py, c.tx - px) + Math.PI; c.until = G.t + CRANE_HOLD; }
  c.busy = G.t < c.until;
  const goal = c.busy ? c.aim : 0;
  let d = goal - c.a; d = Math.atan2(Math.sin(d), Math.cos(d));
  const hk = CRANE_HOOK[b.faction], high = SPINNERS.cy[b.faction][3] - 4;
  // Swing only with the hook up; lower it once the jib is over the work.
  if (Math.abs(d) > 0.3 && c.hook < high - 3) c.hook = Math.min(high, c.hook + CRANE_HOOK_SPEED * dt);
  else {
    c.a += Math.sign(d) * Math.min(Math.abs(d), CRANE_SPEED * dt);
    let want = rest;
    if (c.busy) {   // working: the hook runs up and down (down to the ground beside the yard, never into its own roof)
      const hx = px - Math.cos(c.a) * hk[0] - b.cx * CELL, hy = py - Math.sin(c.a) * hk[0] - b.cy * CELL;
      const low = hx > 2 && hx < b.w * CELL - 2 && hy > 4 && hy < b.h * CELL - 16 ? hk[2] : 6;
      want = low + (high - low) * (0.5 - 0.5 * Math.cos(G.t * 2.6 + b.id));
    }
    if (Math.abs(d) > 0.3) want = high;
    c.hook += Math.sign(want - c.hook) * Math.min(Math.abs(want - c.hook), CRANE_HOOK_SPEED * dt);
  }
  return c;
}
// The hook's cable and block hang from the trolley out along the jib; an amber lamp blinks at the jib's tip while it works.
function drawCraneHook(g, b, c, px, py, pz) {
  const hk = CRANE_HOOK[b.faction], ca = Math.cos(c.a), sa = Math.sin(c.a);
  const hx = px - ca * hk[0], hy = py - sa * hk[0];
  const [x0, y0] = liftPt(hx, hy, (pz - 1) * VK), [x1, y1] = liftPt(hx, hy, c.hook * VK);
  g.strokeStyle = '#141412'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.fillStyle = '#3a3c36'; g.fillRect(x1 - 2, y1 - 1, 4, 3);
  g.fillStyle = '#d8b030'; g.fillRect(x1 - 0.5, y1 + 2, 1, 2);
  if (c.busy && Math.floor(G.t * 2.5) % 2) {
    const L = b.faction === 'soviets' ? 33 : b.faction === 'rebels' ? 30 : 37, [lx, ly] = liftPt(px - ca * L, py - sa * L, (pz + 3.5) * VK);
    g.fillStyle = 'rgba(255,170,40,0.95)'; g.beginPath(); g.arc(lx, ly, 1.3, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,170,40,0.25)'; g.beginPath(); g.arc(lx, ly, 3.2, 0, 7); g.fill();
  }
}

// ---------------------------------------------------------------------------
// Build-up and selling in the iso view: the footprint's pad (a diamond), a scaffold of poles and rails standing at its
// corners, the structure's own model cut off at a rising height (models.js buildSprite), welding sparks at the top and a
// sheen when it is done. Everything is worked out from k, the building's id and the battle clock, so it looks the same
// however often it is drawn; the only things kept are the sprites. k runs 0 to 1 going up and back down when selling.
// ---------------------------------------------------------------------------
let buildSweepT = 0;
function drawBuildUp(g, b, s, x, y, k, selling, camo) {
  const W = b.w * CELL, Hh = b.h * CELL, H = picH(s.img), up = g.upright;
  const pal = palFor(b.faction), soviet = b.faction === 'soviets';
  const mdl = modelCache.get('S' + b.type + camoPal(b.faction, camo).key);
  const hFull = (mdl ? mdl.d : H / VK) * VK, hb = hFull * k + 3;
  const A = [x, y], B = [x + W, y], C = [x, y + Hh], D = [x + W, y + Hh];   // back, right, left and front corners of the diamond
  if (performance.now() - buildSweepT > 5000) { buildSweepT = performance.now(); dropBuildSprites(); }
  // Pad and dust.
  g.upright = false;
  const pc = camo !== undefined ? '#' + (camo | 0x1000000).toString(16).slice(1) : '#000';
  g.globalAlpha = (camo !== undefined ? 0.5 : 0.3) * Math.min(1, k / 0.15);
  g.fillStyle = pc; g.fillRect(x, y, W, Hh);
  g.globalAlpha = 0.8 * Math.min(1, k / 0.15);
  g.strokeStyle = pal.main; g.lineWidth = 1; g.setLineDash([4, 3]); g.strokeRect(x + 0.5, y + 0.5, W - 1, Hh - 1); g.setLineDash([]);
  g.globalAlpha = 1; g.upright = up;
  if (!selling && k < 0.12) {
    const dk = k / 0.12;
    for (const [cx, cy] of [A, B, C, D]) standAt(g, cx, cy, 2 + dk * 5, () => { g.fillStyle = `rgba(190,175,150,${0.5 * (1 - dk)})`; g.beginPath(); g.arc(cx, cy, 2 + dk * 5, 0, 7); g.fill(); });
  }
  // Scaffold: poles at the corners and rails every 8 px, the back two sides before the building and the front two after it.
  const fade = k < 0.85 ? 1 : Math.max(0, (1 - k) / 0.15);
  const pole = soviet ? '#9c3a2a' : '#d8b13a', rail = soviet ? '#8a8d8a' : '#e6c960';
  const pl = (P, h0, h1) => { const [x0, y0] = liftPt(P[0], P[1], h0), [x1, y1] = liftPt(P[0], P[1], h1); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const rl = (P, Q, h) => { const [x0, y0] = liftPt(P[0], P[1], h), [x1, y1] = liftPt(Q[0], Q[1], h); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const scaffold = (poles, rails) => {
    if (fade <= 0) return;
    g.globalAlpha = fade; g.lineWidth = 1.2;
    g.strokeStyle = pole; for (const P of poles) pl(P, 0, hb);
    g.strokeStyle = rail; for (let h = 8; h <= hb; h += 8) for (const [P, Q] of rails) rl(P, Q, h);
    g.globalAlpha = 1; g.lineWidth = 1;
  };
  scaffold([A, B, C], [[A, B], [A, C]]);
  // The structure: its own model cut at the current height, or until that is made, sunk into its pad.
  const step = Math.min(BUILD_STEPS - 1, Math.floor(k * BUILD_STEPS)), layer = buildSprite(b.type, b.faction, step, camo);
  if (layer) blit(g, layer, x, y);
  else {
    g.save(); g.beginPath();
    const top = hFull + 40;
    for (const P of [C, D, B]) { if (P === C) g.moveTo(P[0], P[1]); else g.lineTo(P[0], P[1]); }
    g.lineTo(...liftPt(B[0], B[1], top)); g.lineTo(...liftPt(C[0], C[1], top)); g.closePath(); g.clip();
    blit(g, s, ...liftPt(x, y, -(1 - k) * H), false);
    g.restore();
  }
  // The dish only appears when the build is done, so make its facings now (a few a frame): it then turns from the first frame.
  const sp = SPINNERS[b.type] && SPINNERS[b.type][b.faction];
  if (sp) for (let j = 0; j < 4; j++) spinnerSprite(b.type, b.faction, (((G.t * 60 | 0) * 4 + j) % FACINGS) * Math.PI * 2 / FACINGS, 0);
  scaffold([D], [[B, D], [C, D]]);
  // Welding sparks along the top edge.
  if (!selling || k < 1) {
    const n = 6 + (b.id % 5), f = Math.floor(G.t * 14);
    for (let i = 0; i < n; i++) {
      const e = hash3(b.id, f, i), r = hash3(i, b.id, f + 7), side = Math.floor(e * 4) % 4, t = (e * 7) % 1;
      const [P, Q] = [[A, B], [B, D], [D, C], [C, A]][side];
      const px = P[0] + (Q[0] - P[0]) * t, py = P[1] + (Q[1] - P[1]) * t;
      standAt(g, px, py, hb + r * 3, () => { g.fillStyle = r > 0.5 ? '#fff6c0' : '#ffb030'; g.fillRect(Math.round(px), Math.round(py), 1, 1); });
    }
  }
  // A short white sheen across the finished structure.
  if (!selling && k >= 0.85) {
    const t = (k - 0.85) / 0.15, [XA] = toView(C[0], C[1]), [XB] = toView(B[0], B[1]), [, Yf] = toView(D[0], D[1]);
    const xc = XA + (XB - XA + 20) * t - 10, wd = Math.max(8, (XB - XA) * 0.14), ytop = Yf - hFull - 8, ybot = Yf + 6;
    const pts = [[xc - wd + 10, ytop], [xc + wd + 10, ytop], [xc + wd - 10, ybot], [xc - wd - 10, ybot]].map(([X, Y]) => fromView(X, Y));
    g.save(); g.beginPath(); pts.forEach((P, i) => (i ? g.lineTo(P[0], P[1]) : g.moveTo(P[0], P[1]))); g.closePath(); g.clip();
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 * (1 - t);
    blit(g, layer || s, x, y, false);
    g.restore();
  }
}
// A sprite in solid red, its own shape (for a structure flashing red under a charge); made once per sprite.
const RED_SPR = new WeakMap();
function redSprite(s) {
  let r = RED_SPR.get(s);
  if (r) return r;
  const c = document.createElement('canvas'); c.width = s.img.width; c.height = s.img.height; c._k = s.img._k;
  const x = c.getContext('2d'); x.drawImage(s.img, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#ff2a1e'; x.fillRect(0, 0, c.width, c.height);
  r = { img: c, ox: s.ox, oy: s.oy };
  RED_SPR.set(s, r);
  return r;
}
// A camouflaged structure's owner-only marker (round 17, the Rocket Emplacement): a thin teal outline round its footprint on the
// ground, so its owner finds it under the net beside trees and rocks; brighter and wider, with corner ticks, while selected.
// Drawn only on the owner's own screen (drawStructure: b.team === G.me), so it never shows to an opponent or a spectator.
const CAMP_TEAL = '#38e0c8';
function campMark(g, b, x, y) {
  const sel = G.selection && G.selection.includes(b), w = b.w * CELL, h = b.h * CELL, p = 1.5;
  const pulse = sel ? 0.85 + 0.15 * Math.sin(G.t * 6) : 0.6;
  g.save();
  g.globalAlpha = pulse; g.strokeStyle = CAMP_TEAL; g.lineWidth = sel ? 1.6 : 0.8;
  g.beginPath(); g.rect(x + p, y + p, w - 2 * p, h - 2 * p); g.stroke();
  if (sel) {   // corner ticks just outside the outline
    const q = -1.5, L = Math.min(w, h) * 0.3; g.lineWidth = 1.2; g.beginPath();
    for (const [cx, cy, dx, dy] of [[x + q, y + q, 1, 1], [x + w - q, y + q, -1, 1], [x + q, y + h - q, 1, -1], [x + w - q, y + h - q, -1, -1]]) { g.moveTo(cx + dx * L, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy * L); }
    g.stroke();
  }
  g.restore();
}
function drawStructure(g, b, t) {
  drawVar = G.teams[b.team].variant | 0;
  const camo = b.type === 'pillbox' ? groundColour(b) : undefined;
  const s = structureSprite(b.type, b.faction, camo);
  const x = b.cx * CELL, y = b.cy * CELL;
  let k = b.buildT;
  if (b.sellT > 0) k = Math.min(k, b.sellT / 1.2);
  if (k < 1) { drawBuildUp(g, b, s, x, y, k, b.sellT > 0, camo); return; }
  const st = dmgStage(b), body = st ? damagedSprite(b.type, b.faction, st, camo) : s, stage = Math.min(2, st);   // (heads and turning parts: two stages)
  if (b.hp < b.maxHp) pieceSet(b.type, b.faction, camo, false, st);   // (what it will break into, made ahead in the background once hit: drawFall)
  blit(g, body, x, y);
  // A Specialist's charge on it (world.js demolish): the whole structure flashes red, faster as the fuse runs down (both sides see it).
  if (b.c4T > G.t) {
    const left = Math.max(0, Math.min(1, (b.c4T - G.t) / SPEC_FUSE)), ph = (G.t * (1.5 + (1 - left) * 6)) % 1;
    g.globalAlpha = 0.7 * (0.5 - 0.5 * Math.cos(ph * Math.PI * 2));
    if (g.globalAlpha > 0.01) blit(g, redSprite(body), x, y, false);
    g.globalAlpha = 1;
  }
  if (b.type === 'route' && st < 3) drawRouteCanopy(g, b, x, y);
  if (b.type === 'factory' && b.doorAt != null) {   // the door rolls up for a new unit (world.js spawnUnit)
    const k = doorOpen(G.t - b.doorAt), step = Math.round(k * DOOR_STEPS);
    if (step > 0) blit(g, factoryDoorSprite(b.faction, step), x, y, false);
  }
  const head = HEADS[b.type];
  if (b.type === 'sam') drawSamHead(g, b, x, y, stage);
  else if (head) {
    const kick = b.type === 'turret' ? recoil(b) * 1.6 : 0;   // the Gun Turret's head kicks back when it fires
    const [lx, ly] = liftPt(x + head[1], y + head[2], head[3] * VK), hx = lx - Math.cos(b.tface) * kick, hy = ly - Math.sin(b.tface) * kick * 0.6;
    blit(g, headSprite(b.type, b.faction, b.tface, stage), hx, hy, false);
    const hb = HEAD_BARRELS[b.type];
    if (hb) {   // twin barrels drawn on their own: the one that fired last slides back along itself (and up the slope again)
      const c = Math.cos(b.tface), s = Math.sin(b.tface), fired = Math.max(0, (b.shots || 1) - 1) % 2 ? 1 : -1, rk = recoil(b) * 1.8;
      const sides = viewDepth(s, -c) < 0 ? [-1, 1] : [1, -1];   // the far barrel first
      for (const side of sides) {
        const k = side === fired ? rk : 0;
        const [bx, by] = liftPt(x + head[1] - c * k * hb.axis[0], y + head[2] - s * k * hb.axis[0], (head[3] - k * hb.axis[1]) * VK);
        blit(g, headSprite(b.type, b.faction, b.tface, stage, side), bx, by, false);
      }
    }
    if (b.type === 'ftur') {   // a burst of fire at the projector's mouth, not a gun flash
      if (b.fireT > 0) { g.fillStyle = 'rgba(255,140,40,0.85)'; g.beginPath(); g.arc(hx + Math.cos(b.tface) * 10, hy + Math.sin(b.tface) * 10 - 3, 4 + Math.random() * 2, 0, 7); g.fill(); }
    } else if (b.fireT > 0 && HEAD_TIPS[b.type]) {   // at the end of the barrel that fired (the AA Gun's point at the sky)
      const m = headTip(b, Math.max(0, (b.shots || 1) - 1)); flash(g, ...liftPt(m.x, m.y + m.h, m.h), 2);
    } else if (b.fireT > 0) flash(g, hx + Math.cos(b.tface) * 14, hy + Math.sin(b.tface) * 14 - 2, 2);
  }
  if (b.type === 'remp' && b.def.camo && st < 3) blit(g, rempNetSprite(b.faction, b.exposed ? 1 : 0), x, y, false);   // its camouflage net (models.js), spread while hidden
  if (b.type === 'supplypad' && b.inc && b.inc.crate) {   // (round 17, income.js: the crate under its parachute, landing on the square)
    const k = Math.max(0, Math.min(1, 1 - b.inc.crate.t / SUPPLY_FALL)), [cx, cy] = liftPt(x + 36, y + 42, (1 - k) * 70 * VK), sw = Math.sin(G.t * 3) * 1.5;
    g.save();
    if (k < 0.97) {
      g.strokeStyle = 'rgba(40,40,30,0.8)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(cx - 3, cy - 4); g.lineTo(cx - 9 + sw, cy - 16); g.moveTo(cx + 3, cy - 4); g.lineTo(cx + 9 + sw, cy - 16); g.stroke();
      g.fillStyle = '#d8d2bc'; g.beginPath(); g.ellipse(cx + sw, cy - 17, 10, 5, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#b8b098'; g.fillRect(cx + sw - 1, cy - 22, 2, 5);
    }
    g.fillStyle = '#5a6238'; g.fillRect(cx - 4, cy - 5, 8, 6); g.fillStyle = '#454b2b'; g.fillRect(cx - 4, cy - 5, 8, 1.5);
    g.restore();
  }
  if (b.def.camo && b.team === G.me) campMark(g, b, x, y);   // (round 17: its owner's teal outline; never drawn for anyone else)
  const sp = st < 3 && SPINNERS[b.type] && SPINNERS[b.type][b.faction];   // (gone once the roof under it has come down)
  if (sp) {   // a turning part that is not a weapon (the Soviet radar's dish, the yard's crane)
    const [lx, ly] = liftPt(x + sp[1], y + sp[2], sp[3] * VK);
    let a;
    if (b.type === 'cy') { const c = craneState(b, x + sp[1], y + sp[2], stage); a = c.a; drawCraneHook(g, b, c, x + sp[1], y + sp[2], sp[3]); }
    else a = dishAngle(b, stage);
    blit(g, spinnerSprite(b.type, b.faction, a, stage), lx, ly, false);
  }
  if (b.type === 'pillbox' && b.fireT > 0) { const m = muzzle(b); flash(g, ...liftPt(m.x, m.y + m.h, m.h), 2); }
  const fs = st < 3 && FLAG_SPOTS[b.type] && FLAG_SPOTS[b.type][b.faction];
  if (st < 3 && b.faction === 'soviets' && BANNERS[b.type]) drawBanners(g, b, x, y, palFor(b.faction));
  if (fs) { const pal = palFor(b.faction); standAt(g, x + fs[0], y + fs[1], fs[2] * VK, () => drawFlag(g, x + fs[0], y + fs[1], fs[3], fs[4], pal.main, pal.dark || pal.main, b.id, fs[5])); }
  if (b.type === 'tesla' && b.charge > 0) {
    g.fillStyle = `rgba(140,190,255,${0.25 + 0.45 * b.charge})`;
    g.beginPath(); g.arc(x + 12, y + 35 - 50 * VK, 7 + Math.random() * 3, 0, 7); g.fill();
  }
  if (b.repairing && Math.floor(t * 3) % 2) {
    const cx = Math.round(b.x), cy = Math.round(y + 4);
    g.fillStyle = '#000'; g.fillRect(cx - 4, cy - 4, 9, 9);
    g.fillStyle = '#3ed04a'; g.fillRect(cx - 3, cy - 1, 7, 3); g.fillRect(cx - 1, cy - 3, 3, 7);
  }
}

// The Route Post's canvas canopy (Rebels). Idle: still, with a short sway now and then (each post at its own moment). A squad
// about to come out (world.js updateRoutes sets b.routeIn, the arrival time, on the exit post: an entity field, so an online
// copy and a replay have it too, and the enemy sees it only where it sees the post): for ROUTE_CUE s before and a moment after,
// the canopy flaps fast as air is pushed up the shaft and dust rises from the opening.
const ROUTE_CUE = 2.2;
const dustCache = [];
function dustPuff(rad) {
  if (dustCache[rad]) return dustCache[rad];
  const D = rad * 2 + 2, c = mkCanvas(D, D), g = c.getContext('2d'), img = g.createImageData(D, D), d = img.data, r = rng(rad * 31 + 7);
  for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
    const dx = x + 0.5 - D / 2, dy = y + 0.5 - D / 2, v = 1 - Math.hypot(dx, dy) / rad + (r() - 0.5) * 0.3;
    if (v <= 0) continue;
    const o = (y * D + x) * 4, lit = 1 + (-dx - dy) / (rad * 3);
    d[o] = 176 * lit; d[o + 1] = 156 * lit; d[o + 2] = 118 * lit; d[o + 3] = Math.min(255, v * 330);
  }
  g.putImageData(img, 0, 0);
  return (dustCache[rad] = c);
}
function routeCue(b) { return b.routeIn != null && G.t > b.routeIn - ROUTE_CUE && G.t < b.routeIn + 0.6 ? (G.t - (b.routeIn - ROUTE_CUE)) / (ROUTE_CUE + 0.6) : -1; }
function drawRouteCanopy(g, b, x, y) {
  const cue = routeCue(b);
  let k = 0;
  if (cue >= 0) k = [1, 3, 2, 3][Math.floor(G.t * 9) % 4];   // (wide flaps: frames 1 and 3, the lifts furthest apart)
  else { const ph = (G.t + b.id * 1.7) % 6.5; k = ph < 0.35 ? 1 : ph < 0.6 ? 2 : ph < 0.9 ? 1 : 0; }   // the sway
  blit(g, routeCanopySprite(b.faction, k), x, y, false);
  if (cue < 0) return;
  // Dust: a short puff pushed outward from the foot of the steps (review 2026-12-04), low, so the opening stays readable:
  // thickest just before the squad comes out.
  const a0 = g.globalAlpha, strength = Math.min(1, cue * 2.2) * (cue > 0.85 ? (1 - cue) / 0.15 : 1);
  for (let i = 0; i < 10; i++) {
    const p = ((G.t * 1.1 + i / 10) % 1), r = rng(b.id * 97 + i)(), rad = 3 + Math.round(p * 6);
    const px = x + 24 + (r - 0.5) * (12 + p * 34), py = y + 38 + p * 16, [lx, ly] = liftPt(px, py, (1 + p * 4) * VK);
    g.globalAlpha = a0 * 0.85 * strength * (1 - p * 0.85);
    const pc = dustPuff(rad);
    g.drawImage(pc, Math.round(lx - pc.width / 2), Math.round(ly - pc.height / 2));
  }
  g.globalAlpha = a0;
}
// A destroyed structure or house coming down (world.js fallDown): until its pieces (models.js pieceSet) start to move, its
// model at the damage it had reached (fx.st) shuddering; then its foundation and every piece where world.js stepParts has it, back to front, each
// at its tilt, with a shadow on the ground under those in the air. The heap fades out at the end over the rubble.
function drawFall(g, fx) {
  drawVar = fx.v | 0;
  const camo = fx.btype === 'pillbox' ? groundColour(fx) : undefined, x = fx.cx * CELL, y = fx.cy * CELL;
  const fade = Math.max(0, Math.min(1, (fx.life - fx.t) / 2));
  if (fade <= 0) return;
  // (Pieces not made yet, as for a structure destroyed unhurt: it stands shuddering while the background makes them, and
  // then comes down from that moment.)
  const st = fx.st === undefined ? 3 : fx.st, set = pieceSet(fx.btype, fx.faction, camo, false, st, true);
  if (!set && !fx.parts) fx.wait = fx.t;
  if (set && !fx.parts) fallParts(fx, set.parts.map((q) => ({ x: q.x, y: q.y, cz: q.cz, z0: q.z0, h: q.h, hr: q.hr, n: q.n, ax: q.ax, ay: q.ay })), fx.wait !== undefined && fx.wait < FALL_T + 1 ? fx.wait : 0);
  const t0 = fx.t - (fx.from || 0), shake = !fx.parts || t0 < 1 ? Math.sin(fx.t * 57 + fx.seed) * 0.9 * (1 - Math.min(1, Math.max(0, t0))) : 0;
  if (!fx.parts || fx.parts.every((p) => p.st === 0)) { blit(g, st ? damagedSprite(fx.btype, fx.faction, st, camo) : structureSprite(fx.btype, fx.faction, camo), x + shake, y + shake * 0.4, false); return; }
  g.globalAlpha = fade;
  blit(g, baseSprite(set), x, y, false);
  const key = (p) => viewDepth(p.x + p.dx, p.y + p.dy) * VK + (p.cz + p.dz) * VIEW.F;   // (as voxel.js renderVox orders voxels)
  const order = fx.parts.slice().sort((a, b) => key(a) - key(b));
  for (const p of order) {
    const wx = x + p.x + p.dx + (p.st ? 0 : shake), wy = y + p.y + p.dy, step = Math.round(Math.abs(p.tl) / TILT_STEP) % 8;
    if (p.st === 1 && p.dz < -2) {   // in the air: its shadow on the ground
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(wx, wy, p.hr * 0.9, p.hr * 0.6, 0, 0, 7); g.fill();
    }
    const ps = partSprite(set, p.i, step);
    blit(g, ps.s, ...liftPt(wx, wy, (p.cz + p.dz - ps.zc) * VK), false);
  }
  g.globalAlpha = 1;
}
// A village house (world.js genVillage; models.js houseModel): neutral, so no side colours. Damaged copies as for any
// structure; a fallen house is only rubble in the ground.
// (the diagnostics build's glitch report: each house's picture as last drawn, kept apart from the house, which is saved)
const housePic = new WeakMap();
function housePics() { const out = []; for (const h of (G && G.houses) || []) { const p = housePic.get(h); if (p && p.t > (G.t - 2)) out.push({ id: h.id, type: h.type, n: h.n, team: h.team, stage: dmgStage(h), hp: Math.round(h.hp), img: p.img }); } return out; }
function drawHouse(g, h) {
  drawVar = 0;
  const type = houseStructure(h.type), stage = dmgStage(h), s = structureSprite(type, 'allies');
  if (stage >= 2) pieceSet(type, 'allies', undefined, false, 2);   // (made ahead: drawFall; a house falls from stage 2)
  const fort = h.n ? fortSprite(type, stage) : null;   // held: sandbags and wire (models.js fortifyModel)
  const pic = fort || (stage ? damagedSprite(type, 'allies', stage) : s);
  if (pic && pic.img) housePic.set(h, { img: pic.img, t: G.t });
  blit(g, pic, h.cx * CELL, h.cy * CELL);
  if (type.startsWith('hv:fountain') && stage < 2) fountainWater(g, h);
  // Held by a side: its flag on the roof, and for your own side's houses (and allies') a pip per soldier inside.
  if (h.n && G.teams[h.team]) {
    const t = G.teams[h.team], keep = drawVar; drawVar = t.variant | 0;
    const col = palFor(t.faction).main; drawVar = keep;
    const fi = FORT_INFO.get(type), fl = fi && fi.flag, wx = fl ? h.cx * CELL + fl.x : h.x, wy = fl ? h.cy * CELL + fl.y : h.y, hz = fl ? fl.z * VK : 24;
    standAt(g, wx, wy, hz, () => {
    const x = Math.round(wx), y = Math.round(wy), wave = Math.sin(G.t * 5 + h.id) > 0 ? 1 : 0;
    g.fillStyle = '#1c1c1a'; g.fillRect(x, y - 16, 2, 18);
    const tp = G.teams[h.team]; drawVar = tp.variant | 0; const dark = palFor(tp.faction).dark || col; drawVar = keep;
    drawFlag(g, x + 1, y - 16, 11, 6, col, dark, h.id, false);
    if (alliedSides(h.team, G.me) || G.watching) {
      for (let i = 0; i < h.n; i++) { g.fillStyle = '#000'; g.fillRect(x - 1 + i * 3 - h.n * 1.5, y + 4, 3, 3); g.fillStyle = '#3ed04a'; g.fillRect(x + i * 3 - h.n * 1.5, y + 5, 1, 1); }
    }
    });
  }
}
// The fountain's water: jets from the spout falling into the upper bowl, from the bowl's rim into the basin, and rings
// spreading on the water.
function fountainWater(g, h) {
  const m = modelCache.get('S' + h.type + 'allies');
  if (!m) return;
  const cx = h.x, cy = h.y, t = G.t;
  g.fillStyle = 'rgba(214,234,250,0.85)';
  for (let i = 0; i < 10; i++) {   // the top jet
    const k = (t * 1.3 + i / 10) % 1, a = i * 0.63;
    const r = 2 + k * 6, z = m.spout + 6 * k - 10 * k * k;
    const [px, py] = liftPt(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z * VK); g.fillRect(Math.round(px), Math.round(py), 1, 1);
  }
  g.fillStyle = 'rgba(190,220,245,0.7)';
  for (let i = 0; i < 28; i++) {   // over the wide bowl's rim
    const k = (t * 1.1 + i * 0.37) % 1, a = i * (Math.PI * 2 / 28);
    const r = 15 + k * 6, z = m.bowl + 1 - 13 * k * k;
    if (z < 3) continue;
    const [px, py] = liftPt(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z * VK); g.fillRect(Math.round(px), Math.round(py), 1, 2);
  }
  g.strokeStyle = 'rgba(220,238,255,0.35)'; g.lineWidth = 1;
  for (let i = 0; i < 3; i++) {   // rings on the basin
    const k = (t * 0.45 + i / 3) % 1, r = 22 + k * (m.R - 24);
    g.globalAlpha = 1 - k; g.beginPath(); g.ellipse(...liftPt(cx, cy, 4 * VK), r, r, 0, 0, Math.PI * 2); g.stroke();   // (on the water: turned and squashed with the ground)
  }
  g.globalAlpha = 1;
}
// Village props (world.js villageProps): a lamp's light is drawn over it.
let lampGlowPic = null;
function drawProp(g, p) {
  if (p.k === 'laundry') { drawLaundry(g, p); return; }
  if (p.k === 'boat' || p.k === 'nets') {   // (Heron Fen's fishing village; models here, so the baked sprites' hash of models.js stays)
    const s = sprite('P' + p.k + (p.v | 0) + (p.up ? 'u' : 'd'), () => fishPropModel(p.k, p.v | 0, p.up), 0, 0);
    blit(g, s, p.x, p.y + (p.k === 'boat' && p.up ? Math.round(Math.sin(G.t * 1.3 + p.x * 0.07) * 0.6) : 0));   // the boats bob a little
    return;
  }
  const s = propSprite(p);
  blit(g, s, p.x, p.y);
  if (p.k === 'lamp' && p.up) {
    if (!lampGlowPic) {
      lampGlowPic = mkCanvas(40, 40);
      const c = lampGlowPic.getContext('2d'), gr = c.createRadialGradient(20, 20, 0, 20, 20, 20);
      gr.addColorStop(0, 'rgba(255,220,140,0.55)'); gr.addColorStop(0.35, 'rgba(255,200,110,0.18)'); gr.addColorStop(1, 'rgba(255,190,100,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 40, 40);
    }
    const flick = (0.75 + 0.25 * Math.sin(G.t * 9 + p.x) * Math.sin(G.t * 3.7 + p.y)) * (0.35 + 0.65 * nightLevel());   // faint by day
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = flick;
    const [lx, ly] = liftPt(p.x + 4.5, p.y, 17 * VK);   // (pictures stand at their middle: uprightCtx)
    g.drawImage(lampGlowPic, lx - 12, ly - 12, 24, 24);
    g.globalAlpha = 0.35 * flick; g.drawImage(lampGlowPic, p.x + 4 - 18, p.y + 1 - 10, 36, 20);   // the pool of light on the ground
    g.restore();
  }
}
// A rowboat (v 0: along x, 1: along y; knocked over: swamped, only its gunwale and an oar showing) or nets drying on a
// frame of poles (knocked over: in a heap). Voxel models like the other village props (models.js propModel).
function fishPropModel(kind, v, up) {
  const m = new VModel(-18, -18, 18, 18, 22), wood = '#6e5434', woodD = '#4c3a24', woodL = '#8a6c44';
  const B = (x0, y0, z0, x1, y1, z1, c, mt) => (v % 2 ? m.box(y0, x0, z0, y1, x1, z1, c, mt) : m.box(x0, y0, z0, x1, y1, z1, c, mt));
  if (kind === 'boat') {
    const half = (x) => Math.max(0, 4.6 * Math.sqrt(Math.max(0, 1 - (x / 13) ** 2)) - (x > 8 ? (x - 8) * 0.35 : 0));   // the hull's half beam along it
    if (up) {
      for (let x = -13; x <= 13; x++) {
        const w = Math.round(half(x + 0.5));
        if (w < 1) continue;
        B(x, -w, 0, x + 1, w, 1, woodD, M_ROUGH);                    // the bottom, at the waterline
        B(x, -w, 1, x + 1, -w + 1, 4, wood, M_ROUGH); B(x, w - 1, 1, x + 1, w, 4, wood, M_ROUGH);   // the sides
        B(x, -w, 4, x + 1, -w + 1, 5, woodL, M_ROUGH); B(x, w - 1, 4, x + 1, w, 5, woodL, M_ROUGH); // the gunwale
        B(x, -w + 1, 1, x + 1, w - 1, 2, '#3a4a3a', M_GLASS);        // bilge water
      }
      B(-13, -1, 1, -12, 1, 5, woodD, M_ROUGH); B(12, -1, 1, 13, 1, 6, woodD, M_ROUGH);   // stern and stem
      for (const x of [-6, 2]) B(x, -4, 3, x + 2, 4, 4, woodL, M_ROUGH);                    // thwarts
      B(-4, -9, 4, 5, -8, 5, '#9a8058', M_ROUGH); B(-3, 8, 4, 6, 9, 5, '#9a8058', M_ROUGH);  // oars shipped over the sides
      B(9, -2, 4, 12, 2, 5, '#6a7a5a', M_MATTE);                                            // a heap of net in the bow
    } else {
      for (let x = -12; x <= 12; x++) { const w = Math.round(half(x + 0.5)); if (w >= 1) { B(x, -w, 0, x + 1, -w + 1, 1, woodL, M_ROUGH); B(x, w - 1, 0, x + 1, w, 1, woodL, M_ROUGH); } }
      B(-3, 7, 0, 8, 8, 1, '#9a8058', M_ROUGH);
    }
  } else {   // nets
    if (up) {
      for (const x of [-12, 0, 12]) { B(x, 0, 0, x + 1, 1, 16, woodD, M_ROUGH); }
      B(-12, 0, 15, 13, 1, 16, wood, M_ROUGH);
      for (let x = -11; x < 12; x++) for (let z = 4; z < 15; z++) {
        const sag = Math.round(Math.sin(((x + 12) % 12) / 12 * Math.PI) * 2.5);
        if (z < 4 + sag) continue;
        if ((x + z) % 2 === 0 || z === 14) B(x, 0, z, x + 1, 1, z + 1, (x * 7 + z * 3) % 11 === 0 ? '#c8a040' : '#5f6e5a', M_MATTE);   // mesh, a cork float here and there
      }
      B(-9, 2, 0, -3, 6, 2, '#6a7a5a', M_MATTE); B(-8, 3, 2, -4, 5, 3, '#6a7a5a', M_MATTE);   // a pile of net on the ground
      B(5, 2, 0, 10, 6, 3, '#7a5a3a', M_ROUGH); B(5, 2, 3, 10, 3, 4, woodD, M_ROUGH);           // a fish basket
    } else {
      B(-12, -1, 0, 13, 1, 1, woodD, M_ROUGH);
      for (let i = 0; i < 16; i++) B(-10 + i, -4 + ((i * 5) % 8), 0, -9 + i, -3 + ((i * 5) % 8), 1, '#5f6e5a', M_MATTE);
    }
  }
  return m;
}
// Washing on a line in front of a house, swaying in the wind; gone while the house is held or down, on the ground
// once knocked over.
const CLOTHES = ['#e8e4da', '#c9d8e8', '#b8302a', '#3a5a8a', '#e0c070', '#d8a8b8', '#f2f0ea', '#6a8a4a'];
function drawLaundry(g, p) {
  const h = G.byId.get(p.h);
  if (!h || !h.alive || h.n) return;
  standAt(g, p.x, p.y, 0, () => laundryPixels(g, p));
}
function laundryPixels(g, p) {
  const x0 = Math.round(p.x - p.w / 2), x1 = Math.round(p.x + p.w / 2), y = Math.round(p.y - 5), top = y - 11;
  if (!p.up) { for (let i = 0; i < 5; i++) { g.fillStyle = CLOTHES[(p.v + i * 3) % CLOTHES.length]; g.fillRect(x0 + 4 + i * 7 + ((p.v >> i) & 3), y - 1 + ((p.v >> (i + 2)) & 3), 4, 2); } return; }
  const wind = typeof windNow === 'function' ? windNow() : { x: 4, y: 0 }, k = Math.max(-2, Math.min(2, wind.x * 0.25));
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x0, y + 1, x1 - x0, 1);   // the line's shadow
  g.fillStyle = '#5a4632'; g.fillRect(x0, top, 1, y - top + 1); g.fillRect(x1, top, 1, y - top + 1);   // posts
  const n = Math.max(3, Math.floor((x1 - x0) / 7));
  g.fillStyle = '#d8d4c8';   // the line: a run of pixels at each sag in one rectangle (the same pixels as one at a time)
  for (let i = 0, run = 0, ps = null; i <= x1 - x0 + 1; i++) {
    const sag = i <= x1 - x0 ? Math.round(Math.sin(i / (x1 - x0) * Math.PI) * 2) : null;
    if (sag !== ps && run) { g.fillRect(x0 + i - run, top + 1 + ps, run, 1); run = 0; }
    ps = sag; run++;
  }
  for (let i = 0; i < n; i++) {
    const cx = x0 + 3 + i * ((x1 - x0 - 6) / n), sag = Math.round(Math.sin((cx - x0) / (x1 - x0) * Math.PI) * 2);
    const sway = Math.round(k + Math.sin(G.t * 3 + i * 1.7 + p.v) * 0.8), w = 3 + ((p.v >> i) & 1), hh = 4 + ((p.v >> (i + 1)) & 3);
    g.fillStyle = CLOTHES[(p.v + i * 5) % CLOTHES.length];
    g.fillRect(Math.round(cx), top + 2 + sag, w, 2); g.fillRect(Math.round(cx) + sway, top + 4 + sag, w, hh - 2);
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(Math.round(cx) + sway, top + 2 + sag + hh - 1, w, 1);
  }
}
// Old-style pixel drawing that stands up the screen (the iso view): fn draws in screen pixels laid out round world (x, y)
// as before, and that spot is put where world (x, y), h pixels up, shows.
function standAt(g, x, y, h, fn) {
  const [wx, wy] = liftPt(x, y, h), m = g.getTransform(), up = g.upright;
  g.save(); g.setTransform(1, 0, 0, 1, Math.round(m.a * wx + m.c * wy + m.e - x), Math.round(m.b * wx + m.d * wy + m.f - y)); g.upright = false;
  try { fn(); } finally { g.upright = up; g.restore(); }
}
// A villager (world.js moveFolk), a small figure drawn in pixels: hair, face, shirt and trousers or a skirt, legs
// stepping as they walk, arms up when they run.
const FOLK_LEGS = ['#3b3a36', '#4a3826', '#2f4766', '#5a4632', '#5a5a52'], FOLK_HAIR = ['#2a1d14', '#5a3a22', '#a07c4a', '#cfcac0', '#1c1c1a'], FOLK_SKIN = ['#e0b08c', '#c38d66', '#9a6a48', '#e8c0a0'];
function drawFolk(g, v) { standAt(g, v.x, v.y, 0, () => folkPixels(g, v)); }
function folkPixels(g, v) {
  const L = v.look, x = Math.round(v.x), y = Math.round(v.y), f = v.face;
  const shirt = FOLK_SHIRTS[L % FOLK_SHIRTS.length], legs = FOLK_LEGS[(L >> 3) % FOLK_LEGS.length], hair = FOLK_HAIR[(L >> 6) % FOLK_HAIR.length], skin = FOLK_SKIN[(L >> 9) % FOLK_SKIN.length];
  const skirt = (L >> 12) % 3 === 0, hat = (L >> 14) % 4 === 0, run = v.st === 'flee', moving = v.st !== 'idle';
  const s = moving ? Math.sin(v.ph * (run ? 2.2 : 1.6)) : 0, a = s > 0.3 ? 1 : s < -0.3 ? -1 : 0, bob = moving && Math.abs(s) > 0.7 ? -1 : 0;
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x - 2, y, 5, 1);
  if (skirt) { g.fillStyle = legs === '#3b3a36' ? '#7a3a4a' : legs; g.fillRect(x - 2, y - 5 + bob, 5, 4); g.fillStyle = '#2a2622'; g.fillRect(x - 1 + a, y - 1, 1, 1); g.fillRect(x + 1 - a, y - 1, 1, 1); }
  else { g.fillStyle = legs; g.fillRect(x - 1 + a, y - 5 + bob, 1, 5 - bob); g.fillRect(x + 1 - a, y - 5 + bob, 1, 5 - bob); g.fillRect(x - 1, y - 5 + bob, 3, 1); }
  g.fillStyle = shirt; g.fillRect(x - 2, y - 9 + bob, 5, 4);
  g.fillStyle = skin;
  if (run) { g.fillRect(x - 3, y - 11 + bob, 1, 3); g.fillRect(x + 3, y - 11 + bob, 1, 3); }   // arms up
  else { g.fillRect(x - 3, y - 8 + bob - a, 1, 3); g.fillRect(x + 3, y - 8 + bob + a, 1, 3); }
  g.fillRect(x - 1, y - 12 + bob, 3, 3);
  g.fillStyle = hair; g.fillRect(x - 1, y - 12 + bob, 3, 1); g.fillRect(x - (f > 0 ? 1 : -1), y - 11 + bob, 1, 1);
  if (hat) { g.fillStyle = (L >> 16) & 1 ? '#c9a95a' : '#3b3a36'; g.fillRect(x - 2, y - 13 + bob, 5, 1); g.fillRect(x - 1, y - 14 + bob, 3, 1); }
}
// A hen (world.js moveHens): white or brown, a red comb, wings out when she runs.
function drawHen(g, c) { standAt(g, c.x, c.y, 0, () => henPixels(g, c)); }
function henPixels(g, c) {
  const x = Math.round(c.x), y = Math.round(c.y), peck = !c.flap && Math.sin(c.ph * 2) > 0.7 ? 1 : 0, f = c.face;
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 1, y, 4, 1);
  g.fillStyle = c.white ? '#ece8de' : '#9a5a2a'; g.fillRect(x - 1, y - 3, 4, 3);
  if (c.flap && Math.sin(c.ph) > 0) { g.fillRect(x - 2, y - 4, 1, 2); g.fillRect(x + 3, y - 4, 1, 2); }
  g.fillRect(x + (f > 0 ? 2 : -1), y - 4 + peck, 1, 2);
  g.fillStyle = '#c42a1a'; g.fillRect(x + (f > 0 ? 2 : -1), y - 5 + peck, 1, 1);
  g.fillStyle = '#d0a426'; g.fillRect(x + (f > 0 ? 3 : -2), y - 3 + peck, 1, 1);
}
// Pigeons (world.js villageLife): `air` false draws those sitting on the ground, true those flying or on a roof.
function drawBirds(g, air, x0, y0, x1, y1) {
  for (const f of G.birds || []) for (const b of f.birds) {
    if ((b.alt > 0) !== air || b.x < x0 || b.y < y0 || b.x > x1 || b.y > y1 || !G.seen[cellOfPos(Math.max(0, Math.min(WORLD - 1, b.x)), Math.max(0, Math.min(WORLD - 1, b.y)))]) continue;
    if (b.alt > 0 && f.st !== 0) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(Math.round(b.x), Math.round(b.y), 2, 1); }   // its shadow on the ground
    standAt(g, b.x, b.y, b.alt * VK, () => birdPixels(g, f, b));
  }
}
function birdPixels(g, f, b) {
  {
    const x = Math.round(b.x), y = Math.round(b.y);
    if (b.alt > 0 && f.st !== 0) {
      const up = Math.sin(b.ph) > 0;
      g.fillStyle = '#d6d6d2'; g.fillRect(x - 2, y - (up ? 1 : 0), 2, 1); g.fillRect(x + 1, y - (up ? 1 : 0), 2, 1);
      g.fillStyle = '#7d8088'; g.fillRect(x, y, 1, 1);
    } else {
      const peck = Math.sin(b.ph * 3) > 0.6 ? 1 : 0;
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x - 1, y + 1, 3, 1);
      g.fillStyle = '#80838c'; g.fillRect(x - 1, y - 1, 3, 2);
      g.fillStyle = '#5a5e66'; g.fillRect(x + (b.face > 0 ? 1 : -1), y - 2 + peck, 1, 1);
    }
  }
}

// Flags that fly in the wind (world.js windNow): the cloth streams downwind, waves faster and harder in a gust, droops
// when the wind drops, and swings round when it turns. Drawn live over the structure's sprite, whose model keeps only
// the pole. FLAG_SPOTS: per structure and faction, [pole x, y, top height, cloth length, cloth height, star].
const FLAG_SPOTS = {
  refinery: { allies: [4, 46.5, 22, 8, 5] },
  barracks: { allies: [45, 3.5, 30, 7, 5] },
  outpost: { allies: [39, 10.5, 22, 8, 5], soviets: [39, 10.5, 24, 9, 6, true] },
};
function drawFlag(g, px, py, len, hgt, col, dark, phase, star) {
  const w = windNow(), sp = Math.hypot(w.x, w.y) || 1, st = Math.max(0.2, Math.min(1, sp / (WIND * 1.3)));
  let ux = w.x / sp, uy = (w.y / sp) * 0.22;
  if (Math.abs(ux) < 0.6) ux = ux < 0 ? -0.6 : 0.6;   // blowing up or down the screen it is foreshortened, never a stub
  const droop = (1 - st) * 0.55, freq = 1.8 + st * 2.2, amp = 0.3 + st * 1.1;
  for (let i = 0; i < len; i++) {
    const k = i / len, wave = Math.sin(G.t * freq - i * 0.85 + phase) * amp * k, slope = Math.cos(G.t * freq - i * 0.85 + phase);
    const x = Math.round(px + ux * i * (0.6 + 0.4 * st)), y = Math.round(py + uy * i + droop * i + wave);
    g.fillStyle = slope > 0.35 ? shadeHex(col, 1.18) : slope < -0.35 ? dark : col;
    g.fillRect(x, y, 1, hgt - (i === len - 1 && st < 0.6 ? 1 : 0));
    if (star && i === 2) { g.fillStyle = '#e8c24a'; g.fillRect(x, y + (hgt >> 1) - 1, 1, 2); }
    if (star && (i === 1 || i === 3)) { g.fillStyle = '#e8c24a'; g.fillRect(x, y + (hgt >> 1) - 1, 1, 1); }
  }
}
// Banners on Soviet structures (models.js BANNERS): hung from a rod at the top, the cloth swings sideways with the wind,
// more toward its free end, with a ripple running down it; dark hem, gold star near the top.
function drawBanners(g, b, x, y, pal) {
  const list = BANNERS[b.type];
  if (!list) return;
  const w = windNow(), side = Math.max(-1, Math.min(1, w.x / (WIND * 1.2))), gust = Math.min(1, Math.hypot(w.x, w.y) / (WIND * 1.3));
  list.forEach(([x0, x1, fy, top, len], j) => {
    const ph = b.id * 1.7 + j * 2.1, cx = (x0 + x1) / 2;
    for (let r = 0; r < len; r++) {
      const k = (r + 1) / len, z = top - 1 - r;
      const dx = (side * 1.6 * k * k + Math.sin(G.t * (1 + gust * 1.1) + ph - r * 0.55) * (0.35 + gust * 0.75) * k);
      const ripple = Math.cos(G.t * (1 + gust * 1.1) + ph - r * 0.55);
      // Each row of cloth lies along its wall (the iso view turns the wall): a strip from its left to its right edge.
      const strip = (u0, u1, col) => {
        const m = g.getTransform(), P = (u, h) => { const [wx, wy] = liftPt(x + u + dx, y + fy + 1, h); return [m.a * wx + m.c * wy + m.e, m.b * wx + m.d * wy + m.f]; };
        const q = [P(u0, (z + 1) * VK), P(u1, (z + 1) * VK), P(u1, z * VK), P(u0, z * VK)], up = g.upright;
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.upright = false; g.fillStyle = col;
        g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
        g.upright = up; g.restore();
      };
      strip(x0, x1, r === len - 1 ? (pal.dark || pal.main) : ripple > 0.5 ? shadeHex(pal.main, 1.12) : ripple < -0.5 ? shadeHex(pal.main, 0.88) : pal.main);
      // The gold star, 2.5 rows down: a small cross with a centre.
      const sr = r - 1.5;
      if (Math.abs(sr) <= 1.5) {
        const half = Math.abs(sr) < 0.6 ? 1.5 : 0.5;
        strip(cx - half, cx - half + Math.max(1, Math.round(half * 2)), '#d0a426');
      }
    }
  });
}
const shadeCache = new Map();
function shadeHex(hex, k) {
  const key = hex + k; let v = shadeCache.get(key);
  if (!v) { const c = parseInt(hex.slice(1), 16), f = (s) => Math.min(255, Math.round(((c >> s) & 255) * k)); v = `rgb(${f(16)},${f(8)},${f(0)})`; shadeCache.set(key, v); }
  return v;
}

// A gun's recoil, 0 to 1 (shotAt, set in world.js fireWeapon): it kicks back at once, holds a
// moment, then eases home, slowing as it settles, within 0.3 s.
function recoil(e) {
  const k = G.t - (e.shotAt == null ? -9 : e.shotAt);
  if (k < 0 || k >= 0.3) return 0;
  return k < 0.04 ? 1 : (1 - (k - 0.04) / 0.26) ** 2;
}

// The SAM Site's launcher lives underground: the doors slide apart, then it rises (b.popK,
// set by updateSamPits in world.js: 0 = shut, 0.4 = doors open, 1 = up and ready).
function drawSamHead(g, b, x, y, stage) {
  const ease = (v) => v * v * (3 - 2 * v), k = b.popK || 0;
  const open = ease(Math.min(1, k / 0.4)), rise = ease(Math.max(0, (k - 0.4) / 0.6));
  const o = Math.round(open * 9);
  blit(g, sprite('SAMdoorL', () => samDoor(false), 0, 0, { shadow: false }), x + 15 - o, y + 4, false);
  blit(g, sprite('SAMdoorR', () => samDoor(true), 0, 0, { shadow: false }), x + 24 + o, y + 4, false);
  if (rise <= 0) return;
  const h = HEADS.sam, hz = -9 + (h[3] + 9) * rise, hx = x + h[1], hy = y + h[2] - hz * VK;
  const hs = headSprite('sam', b.faction, b.tface, stage);
  if (rise < 1) {   // the part still below ground is hidden by the pit's south lip
    g.save(); g.beginPath();
    g.rect(x + 16 - 10 * rise, y - 40, 16 + 20 * rise, 40 + 12 + 7 - 3 * VK);
    g.clip(); blit(g, hs, hx, hy, false); g.restore();
  } else blit(g, hs, hx, hy, false);
  if (b.fireT > 0) flash(g, hx + Math.cos(b.tface) * 14, hy + Math.sin(b.tface) * 14 - 2, 2);
}

function drawGhost(g, type, faction, cx, cy) {
  const s = structureSprite(type, faction);
  g.globalAlpha = 0.55;
  g.drawImage(s.img, Math.round(cx * CELL + s.ox), Math.round(cy * CELL + s.oy));
  g.globalAlpha = 1;
}

// Walls and gates (world.js placeWalls): one picture a piece, 24 px wide and 34 high (it stands up to 10 px above its
// cell), made for its kind, the sides it joins on (mask: 1 north, 2 east, 4 south, 8 west), its side's colour, whether
// it is battered and, for a gate, how far its barrier has sunk into the ground (0 shut to GATE_STEPS). Kept by key.
const wallPics = new Map();
const WALL_UP = 10, GATE_STEPS = 4;
function wallPic(id, mask, colour, hurt, open, gm) {
  const key = id + '|' + mask + '|' + colour + '|' + (hurt ? 1 : 0) + '|' + (open | 0) + '|' + (gm | 0);
  let c = wallPics.get(key);
  if (c) return c;
  c = mkCanvas(CELL, CELL + WALL_UP);
  const g = c.getContext('2d'), d = WALL_BY_ID[id], N = mask & 1, E = mask & 2, S = mask & 4, Wt = mask & 8;
  const r = rng(id * 977 + mask * 131 + 7);
  // A raised shape: its footprint (rectangles in cell pixels) drawn as a shadow, then its sides, then its top.
  const raise = (rects, h, top, side, edge) => {
    g.fillStyle = 'rgba(0,0,0,0.28)';
    for (const [x, y, w, hh] of rects) g.fillRect(x + 2, y + WALL_UP + 1, w, hh);
    g.fillStyle = side;
    for (let k = 0; k < h; k++) for (const [x, y, w, hh] of rects) g.fillRect(x, y + WALL_UP - k, w, hh);
    g.fillStyle = top;
    for (const [x, y, w, hh] of rects) g.fillRect(x, y + WALL_UP - h, w, hh);
    if (edge) { g.fillStyle = edge; for (const [x, y, w] of rects) g.fillRect(x, y + WALL_UP - h, w, 1); }
  };
  // The run of a wall through its cell: a middle block and an arm to each side it joins.
  const run = (t) => {
    const a = (CELL - t) / 2, rects = [[a, a, t, t]];
    if (N) rects.push([a, 0, t, a]); if (S) rects.push([a, a + t, t, a]);
    if (Wt) rects.push([0, a, a, t]); if (E) rects.push([a + t, a, a, t]);
    if (!mask) rects[0] = [a - 2, a - 2, t + 4, t + 4];
    return rects;
  };
  if (d.gate) {
    // Two concrete pylons with a ribbed steel barrier between them that sinks into a slot in the ground (open: 0 shut
    // to GATE_STEPS fully down). Across the cell when the wall runs west-east (or stands alone), else down it.
    // A gate is three cells (gm: the sides this cell meets the rest of its gate on): pylons only at its two ends.
    const ns = gm ? !(gm & 10) : !(E || Wt) && (N || S), up = Math.round(8 * (1 - (open || 0) / GATE_STEPS));
    const jA = gm & (ns ? 1 : 8), jB = gm & (ns ? 4 : 2), x0 = jA ? 0 : 6, x1 = jB ? CELL : 18, bw = x1 - x0;
    const T = (x, y, w, h) => (ns ? [y, x, h, w] : [x, y, w, h]);          // laid out for west-east, turned for north-south
    const px = (col, x, y, w, h, z) => { const q = T(x, y, w, h); g.fillStyle = col; g.fillRect(q[0], q[1] + WALL_UP - (z || 0), q[2], q[3]); };
    const pylon = (x) => {
      raise([T(x, 5, 6, 14)], 9, '#b9bcb6', '#74777a', '#d6d9d3');
      raise([T(x + 1, 7, 4, 10)], 11, '#c9ccc6', '#8b8e90', '#e2e5df');     // the stepped cap
      const q = T(x + 1, 9, 4, 6); g.fillStyle = colour; g.fillRect(q[0], q[1] + WALL_UP - 11, q[2], q[3]);
      const l = T(x + 2, 11, 2, 2); g.fillStyle = open >= GATE_STEPS ? '#58e070' : '#ffb028'; g.fillRect(l[0], l[1] + WALL_UP - 11, l[2], l[3]);
    };
    const th = ns ? 8 : 6, b0 = 12 - th / 2;                                // a little thicker seen end on, so it reads
    const barrier = () => {
      px('#1d1f21', x0, b0 - 1, bw, th + 2);                                 // the slot it sinks into
      for (let k = x0; k < x1; k += 2) { px(k % 4 < 2 ? '#d8b024' : '#1c1c1a', k, b0 - 1, 2, 1); px(k % 4 < 2 ? '#1c1c1a' : '#d8b024', k, b0 + th, 2, 1); }
      if (up > 0) { g.fillStyle = 'rgba(0,0,0,0.28)'; const q = T(x0, b0, bw, th); g.fillRect(q[0] + 2, q[1] + WALL_UP + 1, q[2], q[3]); }
      for (let k = 0; k < up; k++) px('#6a7077', x0, b0, bw, th, k);         // its face, ribbed
      if (!ns) for (let k = x0 + 1; k < x1; k += 2) { g.fillStyle = '#474c52'; g.fillRect(k, b0 + th + WALL_UP - up + 1, 1, up); }
      px('#9ba1a7', x0, b0, bw, th, up);                                     // its top: steel with a hazard strip
      for (let k = x0; k < x1; k += 2) px(k % 4 < 2 ? '#e0b828' : '#26241c', k, 11, 2, 2, up);
      px('#c4cad0', x0, b0, bw, 1, up);
    };
    if (ns) { if (!jA) pylon(0); barrier(); if (!jB) pylon(18); } else { barrier(); if (!jA) pylon(0); if (!jB) pylon(18); }
  } else if (d.wire) {
    // Posts and three strands of coiled wire along the run.
    const ew = E || Wt || !(N || S), ns = N || S;
    const strand = (horiz) => {
      for (let k = 0; k < CELL; k++) {
        const wob = Math.round(Math.sin(k * 1.3) * 2), wob2 = Math.round(Math.cos(k * 1.1) * 2);
        const from = horiz ? (Wt || !E ? 0 : 12) : (N || !S ? 0 : 12), to = horiz ? (E || !Wt ? CELL : 12) : (S || !N ? CELL : 12);
        if (k < from || k >= to) continue;
        const px = horiz ? k : 12, py = horiz ? 12 : k;
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(px + (horiz ? 0 : wob) + 1, py + (horiz ? wob : 0) + WALL_UP + 1, 1, 1);
        g.fillStyle = '#b9bec4'; g.fillRect(px + (horiz ? 0 : wob), py + (horiz ? wob : 0) + WALL_UP - 3, 1, 1);
        g.fillStyle = '#7d848c'; g.fillRect(px + (horiz ? 0 : wob2), py + (horiz ? wob2 : 0) + WALL_UP - 1, 1, 1);
        if (k % 4 === 0) { g.fillStyle = '#e4e8ec'; g.fillRect(px + (horiz ? 0 : wob), py + (horiz ? wob : 0) + WALL_UP - 4, 1, 1); }   // barbs
      }
    };
    if (ew) strand(true);
    if (ns) strand(false);
    const post = (x, y) => { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 1, y + WALL_UP, 2, 2); g.fillStyle = '#5a4630'; g.fillRect(x, y + WALL_UP - 6, 2, 7); g.fillStyle = '#7a6244'; g.fillRect(x, y + WALL_UP - 6, 1, 7); };
    post(11, 11);
    if (ew && !E) post(21, 11); if (ew && !Wt) post(1, 11);
    if (ns && !S) post(11, 21); if (ns && !N) post(11, 1);
  } else if (d.key === 'sandbag') {
    // Bags laid like bricks: a wide course on the ground and a narrower one on top, half a bag along. Each bag is a
    // rounded sack with its own shade of burlap, a lit edge and a seam.
    const TOPS = ['#c6b580', '#b9a772', '#cfbf8c', '#bfad78'], SIDES = ['#8f7d4c', '#857344', '#978552', '#8a7848'];
    const bags = [];                                                       // [x, y, w, h, z, lift]
    const course = (horiz, a, b, t, z, lift, off, openA, openB) => {
      const cuts = [a];
      for (let k = off; k < b; k += 8) if (k > a + (openA ? 3 : 1) && k < b - (openB ? 3 : 1)) cuts.push(k);
      cuts.push(b);
      const o = (CELL - t) / 2;
      for (let i = 0; i + 1 < cuts.length; i++) { const p = cuts[i], w = cuts[i + 1] - p; bags.push(horiz ? [p, o, w, t, z, lift] : [o, p, t, w, z, lift]); }
    };
    const ew = E || Wt || !(N || S), nsr = N || S;
    if (ew) { const a = Wt ? 0 : (mask ? 5 : 2), b = E ? CELL : (mask ? 19 : 22); course(true, a, b, 14, 0, 3, 0, !Wt, !E); course(true, a + (Wt ? 0 : 2), b - (E ? 0 : 2), 8, 3, 3, 4, !Wt, !E); }
    if (nsr) { const a = N ? 0 : 5, b = S ? CELL : 19; course(false, a, b, 14, 0, 3, 0, !N, !S); course(false, a + (N ? 0 : 2), b - (S ? 0 : 2), 8, 3, 3, 4, !N, !S); }
    g.fillStyle = 'rgba(0,0,0,0.26)';
    for (const [x, y, w, h, z] of bags) if (!z) g.fillRect(x + 2, y + WALL_UP + 1, w, h);
    bags.sort((p, q) => p[4] - q[4] || (p[1] + p[3]) - (q[1] + q[3]) || p[0] - q[0]);
    for (const [x, y, w, h, z, lift] of bags) {
      const i = (r() * 4) | 0, ty = y + WALL_UP - z - lift, seam = 'rgba(52,42,20,0.8)', x1 = x + w - 1, yb = ty + h + lift - 1;
      g.fillStyle = SIDES[i]; g.fillRect(x, ty + h, w, lift);              // the face toward the camera, sagging darker at the foot
      g.fillStyle = 'rgba(40,32,14,0.4)'; g.fillRect(x, yb, w, 1);
      g.fillStyle = TOPS[i]; g.fillRect(x, ty, w, h);
      if (w > 4 && h > 4) { g.fillStyle = 'rgba(255,248,215,0.3)'; g.fillRect(x + 2, ty + 1, w - 4, h - 3); g.fillStyle = 'rgba(255,250,225,0.3)'; g.fillRect(x + 2, ty + 1, w - 5, 1); }   // the bulge of a full sack
      g.fillStyle = 'rgba(60,48,22,0.28)'; g.fillRect(x, ty + h - 1, w, 1); g.fillRect(x1, ty, 1, h);
      g.fillStyle = seam;                                                  // rounded corners, and the dark gap where bags meet
      g.fillRect(x, ty, 1, 1); g.fillRect(x1, ty, 1, 1); g.fillRect(x, yb, 1, 1); g.fillRect(x1, yb, 1, 1);
      g.fillStyle = 'rgba(52,42,20,0.45)';
      g.fillRect(x1, ty + h - 1, 1, lift + 1); g.fillRect(x, ty + h - 1, 1, lift + 1);
      if (r() < 0.35 && w > 5) { g.fillStyle = 'rgba(70,56,26,0.45)'; g.fillRect(x + 2 + ((r() * (w - 4)) | 0), ty + h, 1, lift - 1); }   // a crease
    }
  } else {
    const rects = run(10);
    raise(rects, 8, '#aeb1ac', '#6c6f72', '#cfd2cd');
    g.fillStyle = colour;                                                  // a line of the side's colour along the top
    for (const [x, y, w, hh] of rects) { if (w >= hh) g.fillRect(x, y + (hh >> 1) + WALL_UP - 8, w, 1); else g.fillRect(x + (w >> 1), y + WALL_UP - 8, 1, hh); }
  }
  if (hurt && !d.wire) {                                                   // battered: chips and cracks
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(20,18,14,0.6)';
    for (let k = 0; k < 14; k++) g.fillRect((r() * CELL) | 0, (r() * (CELL + WALL_UP)) | 0, 1 + (r() * 2 | 0), 1 + (r() * 2 | 0));
    g.globalCompositeOperation = 'source-over';
  }
  wallPics.set(key, c);
  return c;
}
// A sidebar picture for a kind of wall: three pieces of it in a row.
function wallCameo(kind, faction, key) {
  const W = 64, H = 48, c = mkCanvas(W, H), g = c.getContext('2d'), d = WALLS[kind];
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#26313b'); grd.addColorStop(0.5, '#46525c'); grd.addColorStop(0.52, '#4c5530'); grd.addColorStop(1, '#262c16');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.imageSmoothingEnabled = false;
  const col = palFor(faction).main, k = 1.25;
  const row = d.gate ? [[6, 2, 2], [4, 10, 10], [6, 8, 8]] : [[d.id, 2], [d.id, 10], [d.id, 8]];
  row.forEach(([id, mask, gm], i) => g.drawImage(wallPic(id, mask, col, false, 0, gm), Math.round((W - 3 * CELL * k) / 2 + i * CELL * k), Math.round((H - (CELL + WALL_UP) * k) / 2 + 2), CELL * k, (CELL + WALL_UP) * k));
  const url = c.toDataURL();
  cameoCache.set(key, url);
  return url;
}

// A destroyed bridge span (world.js addSpan), drawn over the ground while it is down (ui.js draw): open water where
// its cells were, with a ragged stub of the deck left at each end. Painted once per span with the map's own painter.
const spanRuins = new WeakMap();
function spanRuin(s) {
  let pic = spanRuins.get(s);
  if (pic) return pic;
  const M = 18;   // the painted bridge (rails, and its shadow up to 16 px to one side) reaches past its cells
  const X0 = s.cx * CELL - M, Y0 = s.cy * CELL - M, w = s.w * CELL + 2 * M, h = s.h * CELL + 2 * M, m = MAPS[validMap(G.mapId)];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const terr = G.terr.slice();
  for (const k of s.cells) terr[k] = 4;
  const painter = (bridges) => makeMapPainter(terr, groundSeed(G), G.road, bridges, G.cliff, G.ford, mapTheme(G.mapId), m.bridge, G.hgt, mesaTops(G.mapId), G.mapId);
  g.save();
  g.beginPath();
  for (const k of s.cells) g.rect(cellX(k) * CELL - X0 - M, cellY(k) * CELL - Y0 - M, CELL + 2 * M, CELL + 2 * M);
  g.clip();
  painter([]).paint(g, X0, Y0, w, h);
  const b = G.bridges[s.bi];
  if (b) {
    const full = document.createElement('canvas'); full.width = w; full.height = h;
    painter([b]).paint(full.getContext('2d'), X0, Y0, w, h);
    const len = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y), ux = (b.b.x - b.a.x) / len, uy = (b.b.y - b.a.y) / len, hw = b.w / 2 + 3;
    const r = rng(s.id * 7919 + 13);
    const at = (t, v) => [b.a.x + ux * t - uy * v - X0, b.a.y + uy * t + ux * v - Y0];
    for (const end of [0, 1]) {
      const T = (t) => (end ? len - t : t);
      g.save();
      g.beginPath();
      g.moveTo(...at(T(-CELL), -hw)); g.lineTo(...at(T(-CELL), hw));
      for (let v = hw; v >= -hw; v -= 3) g.lineTo(...at(T(CELL * (0.55 + r() * 0.55)), v));
      g.closePath(); g.clip();
      g.drawImage(full, 0, 0);
      g.restore();
      // Broken edge: a dark line of rubble where the deck ends.
      g.fillStyle = 'rgba(20, 22, 26, 0.55)';
      for (let v = -hw + 3; v <= hw - 3; v += 2 + r() * 3) { const p = at(T(CELL * (0.6 + r() * 0.5)), v); g.fillRect(Math.round(p[0]), Math.round(p[1]), 2, 2); }
    }
  }
  // Debris: broken pieces of the deck lying in the shallows between the two ends, half under water.
  if (b) {
    const len = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y), ux = (b.b.x - b.a.x) / len, uy = (b.b.y - b.a.y) / len, hw = b.w / 2 - 6;
    const r = rng(s.id * 104729 + 7), concrete = m.bridge === 'concrete', ang = Math.atan2(uy, ux);
    const top = concrete ? ['#8d9196', '#7c8085', '#9a9ea3'] : ['#6b5638', '#7a6342', '#5a4730'], side = concrete ? '#4c5055' : '#3a2c1c';
    const n = Math.max(6, Math.round(len * b.w / 2600));
    for (let i = 0; i < n; i++) {
      const t = CELL * 1.5 + r() * Math.max(1, len - CELL * 3), v = (r() * 2 - 1) * hw;
      const px = b.a.x + ux * t - uy * v - X0, py = b.a.y + uy * t + ux * v - Y0;
      const w2 = (i < 3 ? 10 : 4) + r() * (i < 3 ? 10 : 6), h2 = (i < 3 ? 6 : 3) + r() * (i < 3 ? 6 : 4), rot = ang + (r() - 0.5) * 1.6;
      g.save();
      g.translate(Math.round(px), Math.round(py)); g.rotate(rot);
      g.fillStyle = 'rgba(12, 24, 40, 0.45)'; g.fillRect(-w2 / 2 - 1, -h2 / 2 + 1, w2 + 3, h2 + 2);        // its shadow in the water
      g.fillStyle = side; g.fillRect(-w2 / 2, -h2 / 2, w2, h2 + 1);
      g.fillStyle = top[i % 3]; g.fillRect(-w2 / 2, -h2 / 2, w2, h2 - 1);
      g.fillStyle = 'rgba(40, 70, 105, 0.6)'; g.fillRect(-w2 / 2, h2 / 2 - 2 - r() * 2, w2 * (0.4 + r() * 0.6), 3);   // water lapping over one edge
      if (concrete && w2 > 9) { g.fillStyle = '#3a3d40'; g.fillRect(w2 / 2 - 1, -1, 4, 1); g.fillRect(w2 / 2 - 1, 1.5, 3, 1); }   // reinforcing bars
      g.restore();
      g.fillStyle = 'rgba(225, 235, 245, 0.55)';                                                               // foam round it
      for (let k = 0; k < 3; k++) g.fillRect(Math.round(px + (r() - 0.5) * (w2 + 6)), Math.round(py + (r() - 0.5) * (h2 + 6)), 1, 1);
    }
  }
  g.restore();
  pic = { c, x: X0, y: Y0 };
  spanRuins.set(s, pic);
  return pic;
}

// The owner's second tree and rock sheet (ChatGPT, 2026-11-29; credited in CREDITS.md): pics/trees.webp and pics/rocks.webp
// re-cut from it (tools/pics/cut-sheet.py; trees at ref 290 to 44 view px, rocks 270 to 38), so their tables are replaced
// here, before the pictures load (models.js TREE_PICS, ROCK_PICS; here, not there: the sprite bake hashes models.js).
// (Their tables are set in src/tpackpics.js and src/tpack.js, which load after this file: the Copper Bluffs port, rebels-art.)
// A map's own fields (MAPS `fields`: { ore, gems: picture names in pics/, N, NG }; Copper Bluffs: cut from its map picture by
// tools/pics/map-fields.py, in models.js FIELD_PICS' tiles), loaded when first wanted. (Here, not in models.js: the sprite
// bake hashes that file.)
const mapFieldImg = {}, mapFieldCache = new Map();
function mapFieldLoad(k) {
  if (k in mapFieldImg) return;
  mapFieldImg[k] = null;
  if (typeof PIC_ON !== 'undefined' && PIC_ON) fetch('pics/' + k + '.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error(k)))).then((b) => createImageBitmap(b)).then((im) => { mapFieldImg[k] = im; }).catch(() => {});
}
for (const M of Object.values(MAPS)) if (M.fields && !(M.resV10 && !(typeof location !== 'undefined' && /[?&](v10|v11p2)=0\b/.test(location.search)))) { mapFieldLoad(M.fields.ore); mapFieldLoad(M.fields.gems); }   // (fetched as the page loads; not for a map whose ore is drawn from the V10 pieces (32 MB of pictures it never shows: V11 Phase 2); ?v10=0 or ?v11p2=0 fetch them as before)
function mapFieldSprite(mf, gem, lv, cx, cy) {
  const k = gem ? mf.gems : mf.ore;
  mapFieldLoad(k);
  const im = mapFieldImg[k];
  if (!im || typeof FIELD_PICS === 'undefined') return null;
  const F = FIELD_PICS, N = gem ? mf.NG : mf.N, i = cx % N, j = cy % N, key = k + lv + ':' + i + ':' + j;
  let s = mapFieldCache.get(key);
  if (s) return s;
  const c = mkCanvas(F.TW, F.TH), cg = c.getContext('2d');
  const T = TERRAIN_TUNE, ore = !gem && T.on;
  if (ore && (T.oreScale !== 1 || T.oreDouble)) {   // (the tune: the gold drawn bigger, about the cell's middle, and a second set shifted over it)
    const mx = -F.OX * F.K, my = (CELL * Math.SQRT1_2 * 0.5 - F.OY) * F.K, sc = T.oreScale;
    const tile = (ti, tj, dx, dy) => cg.drawImage(im, (tj * N + ti) * F.TW, lv * F.TH, F.TW, F.TH, mx - mx * sc + dx, my - my * sc + dy, F.TW * sc, F.TH * sc);
    if (T.oreDouble) tile((i + 3) % N, (j + 5) % N, -5 * F.K, -2 * F.K);
    tile(i, j, 0, 0);
  } else cg.drawImage(im, (j * N + i) * F.TW, lv * F.TH, F.TW, F.TH, 0, 0, F.TW, F.TH);
  c._k = F.K;
  s = { img: c, ox: F.OX, oy: F.OY, pic: true };
  mapFieldCache.set(key, s);
  return s;
}
// V12 Phase 1: which of models.js's generic pictures a battle's map draws, fetched when the battle starts loading (ui.js
// loading(): not for the paused world behind the start menu), not at page load: the ore and gem
// fields unless the map has its own (MAPS `fields`) or V10's pieces, or snow covers them; the bridge picture on straight
// bridges unless the map has the V11 bridge. genericPicsReady: the Loading card waits for them (a failed fetch counts as done).
let genericPicsWait = null;
function genericPicsFor(g) {
  genericPicsWait = null;
  if (typeof genericPicLoad !== 'function' || (typeof HEADLESS !== 'undefined' && HEADLESS) || !g) return;
  const id = validMap(g.mapId), M = MAPS[id], want = [];
  const anyOre = g.ore && g.ore.some((v) => v), anyGem = g.gem && g.gem.some((v) => v);
  const ownFields = !!M.fields || (typeof tpackV10For === 'function' && tpackV10For(id));
  if (!ownFields && mapTheme(id) !== 'snow') { if (anyOre) want.push('ore'); if (anyGem) want.push('gems'); }
  const straight = (g.bridges || []).some((b) => Math.abs(b.a.x - b.b.x) < 0.5 || Math.abs(b.a.y - b.b.y) < 0.5);
  if (straight && !(typeof tpackV11BridgeFor === 'function' && tpackV11BridgeFor(id))) want.push('bridge');
  if (!want.length) return;
  let left = want.length; genericPicsWait = { left };
  const w = genericPicsWait;
  for (const k of want) genericPicLoad(k).then(() => { w.left--; });
}
const genericPicsReady = () => !genericPicsWait || genericPicsWait.left <= 0;
function drawOre(g, cx, cy, amount, gem) {
  const lv = amount >= 190 ? 3 : amount >= 120 ? 2 : amount >= 60 ? 1 : 0;   // untouched fields (up to 375) look the same as full ones
  const mf = MAPS[validMap(G.mapId)].fields;
  const v10 = typeof tpackV10For === 'function' && tpackV10For(G.mapId) && tpackV10Cell(gem, lv, cx, cy);   // (V10: the cell's own pieces; no enlargement or second set)
  if (v10) { const up = g.upright; g.upright = true; blit(g, v10, cx * CELL, cy * CELL); g.upright = up; return; }
  if (typeof V10_V11 !== 'undefined' && V10_V11 && typeof tpackV10For === 'function' && tpackV10For(G.mapId)) return;   // (V11: never the old field pictures here: the pieces are on their way; the Loading card waits for them)
  const fp = mf ? mapFieldSprite(mf, gem, lv, cx, cy) : typeof fieldSprite === 'function' && fieldSprite(gem, lv, cx, cy);   // (the owner's painted fields: models.js FIELD_PICS)
  if (fp) { const up = g.upright; g.upright = true; blit(g, fp, cx * CELL, cy * CELL); g.upright = up; return; }
  blit(g, (gem ? scenery.gem : scenery.ore)[lv][(cx * 7 + cy * 13) & 3], cx * CELL, cy * CELL);
}

// ---------------------------------------------------------------------------
// Effects: pre-rendered fireballs, smoke puffs and flames
// ---------------------------------------------------------------------------
const EXPL_FRAMES = 16;
const explCache = new Map();
function explFrames(size) {
  if (explCache.has(size)) return explCache.get(size);
  const r = rng(size * 31 + 7);
  const D = Math.ceil(size * 2.6) + 6;
  const NG = 4, GW = Math.ceil(D / NG) + 2, grid = new Float32Array(GW * GW);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const fine = new Float32Array(D * D);
  for (let i = 0; i < fine.length; i++) fine[i] = r();
  const noise = (x, y) => {
    const fx = x / NG, fy = y / NG, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
    const a = grid[y0 * GW + x0], b = grid[y0 * GW + x0 + 1], c = grid[(y0 + 1) * GW + x0], d = grid[(y0 + 1) * GW + x0 + 1];
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  };
  const frames = [];
  for (let f = 0; f < EXPL_FRAMES; f++) {
    const prog = f / (EXPL_FRAMES - 1);
    const c = mkCanvas(D, D), g = c.getContext('2d'), img = g.createImageData(D, D), d = img.data;
    const R = size * (0.4 + 0.8 * Math.sqrt(prog)), cx = D / 2, cy = D / 2 + size * 0.15 - prog * size * 0.55;
    for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
      const n = noise(x + f * 0.6, y + f * 1.3) * 0.75 + fine[y * D + x] * 0.25;
      const dd = Math.hypot(x - cx, (y - cy) * 1.12) / R;
      const v = 1 - dd + (n - 0.5) * 0.7;
      if (v <= 0) continue;
      const heat = v * 1.7 - prog * 1.55;
      let col, a = 255;
      if (heat > 1.05) col = [255, 250, 214];
      else if (heat > 0.8) col = [255, 224, 112];
      else if (heat > 0.55) col = [255, 168, 48];
      else if (heat > 0.32) col = [236, 104, 32];
      else if (heat > 0.14) col = [176, 58, 22];
      else {
        const gr = 38 + n * 46 + (1 - dd) * 12;
        col = [gr, gr * 0.96, gr * 0.9];
        a = Math.min(255, v * 520) * (1 - prog * 0.85);
      }
      const o = (y * D + x) * 4;
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = a;
    }
    g.putImageData(img, 0, 0);
    frames.push(c);
  }
  explCache.set(size, frames);
  return frames;
}
const puffCache = [];
function puff(rad, light) {
  const key = rad * 2 + (light ? 1 : 0);
  if (puffCache[key]) return puffCache[key];
  const D = rad * 2 + 2, c = mkCanvas(D, D), g = c.getContext('2d'), img = g.createImageData(D, D), d = img.data, r = rng(rad * 13 + (light ? 5 : 0));
  for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
    const dx = x + 0.5 - D / 2, dy = y + 0.5 - D / 2, dd = Math.hypot(dx, dy) / rad;
    const v = 1 - dd + (r() - 0.5) * 0.35;
    if (v <= 0) continue;
    const lit = 1 + (-dx - dy) / (rad * 2.4);                // brighter toward the sun
    const base = light ? 196 : 74;
    const o = (y * D + x) * 4;
    d[o] = base * lit; d[o + 1] = base * lit * 0.97; d[o + 2] = base * lit * 0.92; d[o + 3] = Math.min(255, v * 400);
  }
  g.putImageData(img, 0, 0);
  puffCache[key] = c;
  return c;
}
const flameFrames = (() => {
  const out = [];
  for (let f = 0; f < 4; f++) {
    const c = mkCanvas(7, 12), g = c.getContext('2d'), r = rng(f * 9 + 1);
    for (let y = 0; y < 12; y++) {
      const w = Math.max(0, Math.round((y / 12) * 3.5 + (r() - 0.5) * 2));
      for (let x = 3 - w; x <= 3 + w; x++) {
        const hot = 1 - Math.abs(x - 3) / (w + 1) + (y / 12) * 0.6;
        g.fillStyle = hot > 1.2 ? '#fff4b0' : hot > 0.95 ? '#ffd050' : hot > 0.7 ? '#ff9228' : '#d8461a';
        g.fillRect(x, y, 1, 1);
      }
    }
    out.push(c);
  }
  return out;
})();

const CRASH_LAST = new WeakMap();   // a falling aircraft's last tilted picture (kept off the effect: not saved or sent)
function drawEffect(g, fx) {
  drawVar = fx.v | 0;
  const k = fx.t / fx.life;
  switch (fx.type) {
    case 'sweep': {   // Radar Sweep (Round 12): a green radar ring and a turning beam, for the side that swept and its allies only
      if (fx.onlyTeam !== undefined && typeof G === 'object' && G && !alliedSides(fx.onlyTeam, G.me) && !(typeof Replay === 'object' && Replay.playing)) break;
      const a = Math.min(1, (1 - k) * 4) * Math.min(1, fx.t * 4), r = fx.r, sw = fx.t * 2.4;
      g.globalAlpha = a;
      g.strokeStyle = 'rgba(120,255,150,0.75)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(fx.x, fx.y, r, r * 0.75, 0, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(120,255,150,0.3)'; g.lineWidth = 1;
      for (const q of [0.33, 0.66]) { g.beginPath(); g.ellipse(fx.x, fx.y, r * q, r * q * 0.75, 0, 0, 7); g.stroke(); }
      g.fillStyle = 'rgba(120,255,150,0.18)';
      g.beginPath(); g.moveTo(fx.x, fx.y); g.ellipse(fx.x, fx.y, r, r * 0.75, 0, sw, sw + 0.7); g.closePath(); g.fill();
      g.globalAlpha = 1;
      break;
    }
    case 'expl': {
      const size = fx.size < 8 ? 7 : fx.size < 12 ? 11 : fx.size < 16 ? 15 : 22;
      const frames = explFrames(size), f = frames[Math.min(EXPL_FRAMES - 1, Math.floor(k * EXPL_FRAMES))];
      g.drawImage(f, Math.round(fx.x - f.width / 2), Math.round(fx.y - f.height / 2));
      if (fx.debris && k < 0.8) {
        const r = rng(fx.seed);
        g.fillStyle = '#2a2622';
        for (let i = 0; i < 10; i++) {
          const a = r() * Math.PI * 2, v = (0.5 + r()) * fx.size * 1.8;
          const [px, py] = liftPt(fx.x + Math.cos(a) * v * k, fx.y + Math.sin(a) * v * k * 0.7, Math.sin(k * Math.PI) * fx.size);   // out over the ground, up and down again
          g.fillRect(Math.round(px), Math.round(py), 2, 1);
        }
      }
      break;
    }
    case 'flakburst': {
      // A flash, then several overlapping black puffs spreading out and thinning.
      const r = rng(fx.seed);
      if (fx.t < 0.12) { g.fillStyle = 'rgba(255,190,90,0.85)'; g.beginPath(); g.arc(fx.x, fx.y, 3 + fx.t * 20, 0, 7); g.fill(); }
      g.globalAlpha = Math.max(0, 0.9 * (1 - k * k));
      for (let i = 0; i < 4; i++) {
        const ox = (r() - 0.5) * 8 * (0.5 + k), oy = (r() - 0.5) * 6 * (0.5 + k), rad = Math.max(2, Math.min(14, Math.round((2.5 + r() * 2) * (0.7 + k * 1.6))));
        const pc = puff(rad, false);
        g.drawImage(pc, Math.round(fx.x + ox - pc.width / 2), Math.round(fx.y + oy - pc.height / 2));
      }
      g.globalAlpha = 1;
      break;
    }
    case 'smoke': {
      const rad = Math.max(1, Math.min(14, Math.round(fx.r * (0.6 + k * 1.3))));
      const light = fx.color === '#c9c7c0' || fx.color === '#9a968c' || fx.color === '#8a7650';
      const pc = puff(rad, light);
      g.globalAlpha = Math.max(0, (fx.alpha || 0.55) * (1 - k));
      g.drawImage(pc, Math.round(fx.x - pc.width / 2), Math.round(fx.y - pc.height / 2));
      g.globalAlpha = 1;
      break;
    }
    case 'bolt': {   // a lightning bolt coming down on (fx.x, fx.y), forked, with a flash where it lands (world.js boltStrike)
      const a = k < 0.2 ? 1 : k < 0.3 ? 0.3 : k < 0.45 ? 0.9 : Math.max(0, 1 - (k - 0.45) / 0.55), r = rng(fx.seed | 0), pts = [[fx.x + (r() - 0.5) * 80, fx.y - 320]], forks = [];
      for (let i = 1; i <= 16; i++) {
        const [px] = pts[i - 1], ny = fx.y - 320 + 320 * i / 16, nx = i === 16 ? fx.x : px + (r() - 0.5) * 26 + (fx.x - px) * 0.18;
        pts.push([nx, ny]);
        if (i > 3 && i < 13 && r() < 0.3) { const f = [[nx, ny]], dir = r() < 0.5 ? -1 : 1; for (let j = 1; j < 5; j++) f.push([f[j - 1][0] + dir * (5 + r() * 10), f[j - 1][1] + 6 + r() * 9]); forks.push(f); }
      }
      g.lineJoin = 'round';
      for (const [wd, col] of [[6, `rgba(150,170,255,${0.25 * a})`], [2.5, `rgba(205,218,255,${0.65 * a})`], [1, `rgba(255,255,255,${a})`]]) {
        g.strokeStyle = col; g.lineWidth = wd;
        for (const line of [pts, ...forks]) { g.beginPath(); g.moveTo(line[0][0], line[0][1]); for (const p of line) g.lineTo(p[0], p[1]); g.stroke(); }
      }
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,250,220,${0.6 * a})`; g.beginPath(); g.arc(fx.x, fx.y, 9, 0, 7); g.fill();
      g.globalCompositeOperation = 'source-over';
      break;
    }
    case 'fire': {
      const f = flameFrames[(Math.floor(fx.t * 12 + (fx.x | 0)) % 4 + 4) % 4], sc = fx.s || 1;   // (x can be below 0 once lifted up the screen)
      g.globalAlpha = Math.min(1, (1 - k) * 3);
      if (sc > 1.3) {   // a big blaze lights up what is around it
        // (its fading in the alpha, not the colour: the same shape every frame, which gl.js R.keep puts in again; 0.12 * m as before)
        const m = Math.min(1, (1 - k) * 3), ga = g.globalAlpha;
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = ga * m;
        const glow = () => { g.fillStyle = 'rgba(255,120,30,0.12)'; g.beginPath(); g.arc(...liftPt(fx.x, fx.y, 4 * sc), 6 * sc, 0, 7); g.fill(); };
        if (typeof GLR === 'object' && GLR.keep) GLR.keep(g, fx, fx.x + ',' + fx.y + ',' + sc, glow); else glow();
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = ga;
      }
      // The flame's foot on its spot: placed by its middle (art.js uprightCtx), half its height up the screen.
      const w = sc === 1 ? f.width : Math.round(7 * sc * (1 - k * 0.4)), h = sc === 1 ? f.height : Math.round(12 * sc * (1 - k * 0.5)), foot = sc === 1 ? 11 - f.height : -1;
      const [cx, cy] = liftPt(fx.x, fx.y, h / 2 + foot);
      g.drawImage(f, cx - w / 2, cy - h / 2, w, h);
      g.globalAlpha = 1;
      break;
    }
    case 'tracer': {
      g.globalAlpha = 1 - k;
      g.strokeStyle = '#ffe48a'; g.lineWidth = 1;
      // Each end at its height (world.js: the gun's h0, the target's h2, folded into y), straight up the screen.
      const [ax, ay] = liftPt(fx.x, fx.y + (fx.h0 || 0), fx.h0 || 0), [bx, by] = liftPt(fx.x2, fx.y2 + (fx.h2 || 0), fx.h2 || 0);
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      g.fillStyle = '#fffbe0'; g.fillRect(Math.round(bx - 1), Math.round(by - 1), 2, 2);
      g.globalAlpha = 1;
      break;
    }
    case 'spark': {
      g.fillStyle = k < 0.5 ? '#fff4c0' : '#ffaa40';
      g.fillRect(Math.round(fx.x - 1), Math.round(fx.y - 1), 2, 2);
      break;
    }
    case 'tesla': {
      const r = rng(fx.seed + Math.floor(fx.t * 30));
      const [x1, y1] = liftPt(fx.x, fx.y + (fx.h0 || 0), fx.h0 || 0), [x2, y2] = liftPt(fx.x2, fx.y2 + (fx.h2 || 0), fx.h2 || 0);
      g.globalAlpha = 1 - k * 0.6;
      for (let pass = 0; pass < 3; pass++) {
        g.strokeStyle = pass === 2 ? '#ffffff' : pass === 1 ? 'rgba(150,200,255,0.9)' : 'rgba(80,130,255,0.35)';
        g.lineWidth = pass === 2 ? 1 : pass === 1 ? 2 : 5;
        g.beginPath(); g.moveTo(x1, y1);
        const n = 9;
        for (let i = 1; i < n; i++) {
          const tt = i / n;
          g.lineTo(x1 + (x2 - x1) * tt + (r() - 0.5) * 11, y1 + (y2 - y1) * tt + (r() - 0.5) * 11);
        }
        g.lineTo(x2, y2); g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'corpse': {
      g.globalAlpha = Math.min(1, (1 - k) * 3);
      const pal = FACTIONS[fx.faction].pal;
      const x = Math.round(fx.x), y = Math.round(fx.y);
      g.fillStyle = 'rgba(90,20,14,0.7)'; g.fillRect(x - 3, y + 1, 5, 2);
      g.fillStyle = '#3a3d2c'; g.fillRect(x - 4, y - 1, 3, 2);
      g.fillStyle = pal.dark; g.fillRect(x - 1, y - 2, 4, 3);
      g.fillStyle = C.skin; g.fillRect(x + 3, y - 2, 2, 2);
      g.globalAlpha = 1;
      break;
    }
    case 'husk': drawHusk(g, fx); break;
    case 'ragdoll': {
      if ((fx.stagger && fx.stagger.t > 0) || fx.shock > 0) {
        // Still on his feet: staggering in flames, or jerking under a Tesla bolt.
        const fr = fx.shock > 0 ? (Math.random() < 0.5 ? 3 : 0) : 1 + (Math.floor(fx.t * 8) % 2);
        const jx = fx.shock > 0 ? (Math.random() - 0.5) * 2 : 0;
        blit(g, infSprite({ type: fx.unitType, faction: fx.faction, face: fx.face }, palFor(fx.faction), fr), fx.x + jx, fx.y);
        break;
      }
      const z = fx.P[8], ga = g.globalAlpha;
      if (fx.sink) g.globalAlpha = ga * Math.max(0, Math.min(1, (fx.life - fx.t) / AM_SINK));   // (aftermath.js: fading away)
      const body = () => {
        if (fx.pool) drawPool(g, fx, Math.min(1, fx.pool.t / fx.pool.dur));
        else { g.fillStyle = `rgba(0,0,0,${0.3 / (1 + z / 20)})`; g.beginPath(); g.ellipse(fx.P[6], fx.P[7] + 1, 6, 2.5, 0, 0, 7); g.fill(); }
        drawRagBody(g, fx);
      };
      // Lying still (its pool spread, or fading away: world.js updateRagdoll no longer moves it): gl.js R.keep puts in the same
      // quads again, faded by globalAlpha.
      if ((fx.sink || (fx.pool && fx.pool.t >= fx.pool.dur)) && typeof GLR === 'object' && GLR.keep) GLR.keep(g, fx, fx.pool ? 'p' : 'n', body);
      else if (fx.pool && typeof GLR === 'object' && GLR.keep && GLR.opt && GLR.opt.bpool) {
        // (round 6, GLR.opt.bpool: the body lies still while its pool spreads: the body kept, and the pool kept too while its
        // size stays the same to a quarter of a pixel, so its 12 ellipses are recorded again only as it grows by that)
        const k = Math.min(1, fx.pool.t / fx.pool.dur), q = Math.round(fx.pool.r * (1 - (1 - k) * (1 - k)) * 4);
        GLR.keep(g, fx.pool, q, () => drawPool(g, fx, k, q / 4));
        GLR.keep(g, fx, 'b', () => drawRagBody(g, fx));
      } else body();
      g.globalAlpha = ga;
      break;
    }
    case 'turret': {
      const sh = 0.4 / (1 + fx.z / 25);
      g.fillStyle = `rgba(0,0,0,${sh})`; g.beginPath(); g.ellipse(fx.x, fx.y + 1, 7, 3, 0, 0, 7); g.fill();
      drawTurretAt(g, fx, fx.z);
      break;
    }
    case 'flare': {
      // A burning flare: a flickering white-hot core in an orange glow, trailing a smoke streak
      // that lingers and drifts after it.
      const a = Math.max(0, 1 - k), tr = fx.trail || [];
      for (let i = 1; i < tr.length; i++) {
        const q = i / tr.length;
        g.strokeStyle = `rgba(214,210,200,${0.5 * q * (0.4 + 0.6 * a)})`; g.lineWidth = 1 + (1 - q) * 1.5;
        g.beginPath(); g.moveTo(...liftPt(tr[i - 1].x, tr[i - 1].y, tr[i - 1].l || 0)); g.lineTo(...liftPt(tr[i].x, tr[i].y, tr[i].l || 0)); g.stroke();
      }
      if (a <= 0) break;
      const fl = 0.75 + Math.random() * 0.25;
      g.fillStyle = `rgba(255,150,40,${0.22 * a * fl})`; g.beginPath(); g.arc(fx.x, fx.y, 7, 0, 7); g.fill();
      g.fillStyle = `rgba(255,190,80,${0.45 * a * fl})`; g.beginPath(); g.arc(fx.x, fx.y, 4, 0, 7); g.fill();
      g.fillStyle = `rgba(255,252,235,${a})`; g.fillRect(Math.round(fx.x - 1.5), Math.round(fx.y - 1.5), 3, 3);
      break;
    }
    case 'crash': {
      // A downed aircraft falling at its real attitude (world.js updateCrash: pitch and roll): its model turned that way
      // (models.js tiltSprite), kept from the last frame while a new picture waits its turn. Without one (level, or none made
      // yet), the usual sprite, its roll squashing it across the line of flight and darker upside down.
      const fake = { def: fx.def, face: fx.face, faction: fx.faction }, pal = palFor(fx.faction);
      let s = tiltSprite(fake, pal, fx.pitch || 0, fx.roll || 0);
      const last = CRASH_LAST.get(fx);
      if (s === undefined) s = last && Math.abs(angDiff(last.face, fx.face)) < 0.6 ? last.s : null;
      if (s) CRASH_LAST.set(fx, { s, face: fx.face });
      const tilted = !!s, hgt = fx.alt / VK;
      if (!s) s = hullSprite(fake, pal);
      const zo = tilted ? (s.zoff || 0) * VK : 0;
      const sq = tilted ? 1 : Math.max(0.2, Math.abs(Math.cos(fx.roll || 0))), inv = !tilted && Math.cos(fx.roll || 0) < 0;
      const [shx, shy] = fromView((hgt - (tilted ? s.zoff || 0 : 0)) * SHADOW_DX, (hgt - (tilted ? s.zoff || 0 : 0)) * SHADOW_DY * VIEW.F), [bx, by] = liftPt(fx.x, fx.y, fx.alt - zo), [rx, ry] = liftPt(fx.x, fx.y, fx.alt + 9 * VK);
      const squash = (x, y) => { g.translate(x, y); g.rotate(fx.face); g.scale(1, sq); g.rotate(-fx.face); };
      if (s.sh) {
        g.save(); squash(fx.x + shx, fx.y + shy);
        g.globalAlpha = 0.3; g.drawImage(s.sh, Math.round(s.sox), Math.round(s.soy)); g.restore();
      }
      g.save(); squash(bx, by);
      if (inv) g.filter = 'brightness(0.55)';
      g.drawImage(s.img, Math.round(s.ox), Math.round(s.oy)); g.restore();
      if (!fx.jet && !fx.ground && fx.tip === undefined) {   // the rotor still turning, losing speed
        const ra = fx.t * 25;
        g.strokeStyle = 'rgba(28,28,24,0.75)'; g.lineWidth = 1.2; g.beginPath();
        for (let i = 0; i < 2; i++) { const a = ra + i * Math.PI / 2; g.moveTo(rx - Math.cos(a) * 13, ry - Math.sin(a) * 12); g.lineTo(rx + Math.cos(a) * 13, ry + Math.sin(a) * 12); }
        g.stroke();
      }
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,170,60,0.85)' : 'rgba(255,110,30,0.85)';
      g.beginPath(); g.arc(bx + (Math.random() - 0.5) * 6, by + (Math.random() - 0.5) * 4, 2.5 + Math.random() * 2, 0, 7); g.fill();
      if (fx.ground) {   // sparks off the belly as it scrapes along
        g.fillStyle = 'rgba(255,220,140,0.9)';
        for (let i = 0; i < 3; i++) g.fillRect(Math.round(fx.x - fx.vx * 0.04 * (1 + i) + (Math.random() - 0.5) * 8), Math.round(fx.y - fx.vy * 0.04 * (1 + i) + (Math.random() - 0.5) * 4), 1, 1);
      }
      break;
    }
    case 'eject': {
      // The seat and pilot riding the rocket up, flame beneath.
      const hgt = fx.alt / VK, [shx, shy] = fromView(hgt * SHADOW_DX, hgt * SHADOW_DY * VIEW.F), at = (h) => liftPt(fx.x, fx.y, fx.alt + h);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(fx.x + shx, fx.y + shy, 3, 2, 0, 0, 7); g.fill();
      if (fx.t < 0.3) {
        g.fillStyle = 'rgba(255,200,90,0.9)'; g.beginPath(); g.ellipse(...at(-6), 1.6, 3.5 + Math.random() * 2, 0, 0, 7); g.fill();
      }
      const [sx, sy] = at(-1.5);
      g.fillStyle = '#2b2b27'; g.fillRect(Math.round(sx - 2.5), Math.round(sy - 2.5), 5, 5);
      blit(g, infSprite({ type: 'pilot', faction: fx.faction, face: fx.face }, palFor(fx.faction), 4), ...at(-3), false);
      break;
    }
    case 'vchunk': {
      // A lump knocked off a structure (world.js structureDamageFx; models.js debrisSet): tumbling as it flies, a shadow below.
      const set = debrisSet(fx.btype, fx.faction), fade = Math.min(1, (fx.life - fx.t) / 1.5);
      if (!set.parts.length) break;
      g.globalAlpha = fade;
      const hgt = fx.alt / VK, [shx, shy] = fromView(hgt * SHADOW_DX, hgt * SHADOW_DY * VIEW.F);
      if (fx.alt > 0.5) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(fx.x + shx, fx.y + shy, 2.5, 1.5, 0, 0, 7); g.fill(); }
      const step = ((Math.floor(Math.abs(fx.rot) / (Math.PI / 4)) % 4) + 4) % 4, face = ((Math.floor(fx.rot * 1.3 / (Math.PI / 4)) % 8) + 8) % 8;
      const d = debrisSprite(set, fx.i | 0, step, face);
      blit(g, d.s, ...liftPt(fx.x, fx.y, fx.alt - d.zc * VK), false);
      g.globalAlpha = 1;
      break;
    }
    case 'frag': {
      // A loose piece of wreckage: shadow below, the piece turning as it flies.
      const hgt = fx.alt / VK, fade = Math.min(1, (fx.life - fx.t) / 1.5);
      g.globalAlpha = fade;
      const [shx, shy] = fromView(hgt * SHADOW_DX, hgt * SHADOW_DY * VIEW.F);
      if (fx.alt > 0.5) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(Math.round(fx.x + shx - fx.w / 2), Math.round(fx.y + shy), Math.ceil(fx.w), 1); }
      g.save(); g.translate(...liftPt(fx.x, fx.y, fx.alt)); g.rotate(fx.rot); g.scale(1, 0.6 + 0.4 * Math.abs(Math.cos(fx.rot * 1.7)));
      g.fillStyle = fx.color; g.fillRect(-fx.w / 2, -fx.h / 2, fx.w, fx.h);
      if (FRAME_ART > 1 && fx.w >= 2 && fx.h >= 1.5) {   // HD: a lit edge and a shaded edge, so a plate reads as metal with thickness
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(-fx.w / 2, -fx.h / 2, fx.w, 0.5);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-fx.w / 2, fx.h / 2 - 0.5, fx.w, 0.5);
      }
      if (fx.burning && fx.t < 3) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,170,60,0.9)' : 'rgba(255,110,30,0.9)'; g.fillRect(-1, -1, 2, 2); }
      g.restore(); g.globalAlpha = 1;
      break;
    }
    case 'wheel': {
      // A wheel torn off a vehicle (world.js updateWheel): its rim drawn as a disc turned in 3D (axle swung by hd, tipped by
      // lean), so it shows round when side-on and thin when edge-on; a lighter hub and one bolt that turns as it rolls.
      const fade = Math.min(1, (fx.life - fx.t) / 2), R = fx.r, hgt = fx.z / VK;
      g.globalAlpha = fade;
      const fl = fx.burn > 0 && Math.random() < 0.5;
      // (lying flat and not burning, it no longer changes but for its fade: gl.js R.keep puts in the same quads again)
      const wheelBody = () => {
      const [shx, shy] = fromView(hgt * SHADOW_DX, hgt * SHADOW_DY * VIEW.F);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(fx.x + shx, fx.y + shy + 0.5, R * 0.9, R * 0.5, 0, 0, 7); g.fill();
      const ch = Math.cos(fx.hd), sh = Math.sin(fx.hd), cl = Math.cos(fx.lean), sl = Math.sin(fx.lean);
      const ax = -sh * cl, ay = ch * cl, az = sl;                       // the axle
      const ux = ch, uy = sh, vx = -az * uy, vy = az * ux, vz = ax * uy - ay * ux;   // two directions in the wheel's face
      const hd = FRAME_ART > 1, NP = hd ? 28 : 12;   // (HD: rounder, with a tyre wall and five bolts round the hub)
      const disc = (rr, col, rot) => {
        g.fillStyle = col; g.beginPath();
        for (let i = 0; i < NP; i++) {
          const q = i / NP * Math.PI * 2 + (rot || 0), c = Math.cos(q) * rr, s2 = Math.sin(q) * rr;
          const [px, py] = liftPt(fx.x + ux * c + vx * s2, fx.y + uy * c + vy * s2, fx.z + vz * s2);
          if (i) g.lineTo(px, py); else g.moveTo(px, py);
        }
        g.fill();
      };
      disc(R + 0.5, '#121210');                                       // dark outline, so it reads against the ground
      disc(R, fx.burn > 0 ? '#24221f' : '#3a3833');
      const on = (rr, q) => { const c = Math.cos(q) * rr, s2 = Math.sin(q) * rr; return liftPt(fx.x + ux * c + vx * s2, fx.y + uy * c + vy * s2, fx.z + vz * s2); };
      if (hd) {
        disc(R * 0.8, fx.burn > 0 ? '#2c2a26' : '#46443e');   // the tyre's wall, a little lighter than the tread
        disc(R * 0.6, '#1c1b18');                            // the rim's lip
        disc(R * 0.55, fx.burn > 0 ? '#5a5852' : '#8a8a80');
        disc(R * 0.22, fx.burn > 0 ? '#3a3833' : '#6a6a62');  // the hub cap
        g.fillStyle = fx.burn > 0 ? '#6a6862' : '#b0b0a6';
        for (let i = 0; i < 5; i++) { const [bx, by] = on(R * 0.38, fx.roll + i * 1.2566); g.fillRect(frameRound(bx - 0.25), frameRound(by - 0.25), 0.5, 0.5); }
      } else {
        disc(R * 0.55, '#8a8a80');
        const [bx, by] = on(R * 0.3, fx.roll);
        g.fillStyle = '#9a9a90'; g.fillRect(Math.round(bx), Math.round(by), 1, 1);
      }
      };
      if (fx.flat && !(fx.burn > 0) && typeof GLR === 'object' && GLR.keep) GLR.keep(g, fx, 'flat', wheelBody); else wheelBody();
      if (fl) { const [fx2, fy2] = liftPt(fx.x, fx.y, fx.z + R); g.fillStyle = Math.random() < 0.5 ? 'rgba(255,170,60,0.85)' : 'rgba(255,110,30,0.85)'; g.fillRect(Math.round(fx2 - 1), Math.round(fy2 - 1), 2, 2); }
      g.globalAlpha = 1;
      break;
    }
    case 'board': drawBoarding(g, fx); break;
    case 'sink': {   // a ship going down (world.js shipSinks): it settles lower and fades into the water, with bubbles
      const pal = palFor(fx.faction), sp = facingSprite('Nw' + fx.ut + pal.key, () => fx.ut === 'cvship' ? carrierModel(pal, 0) : shipWhole(pal, fx.ut), fx.face);
      const a = g.globalAlpha;
      g.globalAlpha = a * Math.max(0, 1 - k * 1.15);
      blit(g, sp, fx.x, fx.y + k * 5, false);
      g.globalAlpha = a * (1 - k) * 0.8; g.fillStyle = '#e8f0f2';
      const r = rng((fx.x * 7 + fx.y) | 0);
      for (let i = 0; i < 6; i++) { const ph = (k * 3 + r()) % 1; g.fillRect(Math.round(fx.x + (r() - 0.5) * 18), Math.round(fx.y + (r() - 0.5) * 8 - ph * 2), 1, 1); }
      g.globalAlpha = a;
      break;
    }
    // Order confirmations (PC test build, ui.js confirmMark), drawn on the ground (the world's own transform: squares lie
    // flat as diamonds): a move, four chevrons closing on the spot round a small cell; an attack, red brackets closing on
    // the target, then two blinks.
    case 'ordMove': {
      const a = k < 0.6 ? 1 : (1 - k) / 0.4, d = 6 + 16 * Math.pow(1 - Math.min(1, k * 1.6), 2), c = 5;
      const path = () => {
        g.beginPath();
        for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const px = fx.x + ux * d, py = fx.y + uy * d, vx2 = -uy, vy2 = ux;
          g.moveTo(px + ux * c + vx2 * c, py + uy * c + vy2 * c); g.lineTo(px, py); g.lineTo(px + ux * c - vx2 * c, py + uy * c - vy2 * c);
        }
        g.rect(fx.x - 3, fx.y - 3, 6, 6);
      };
      g.globalAlpha = a; path(); g.lineJoin = 'miter';
      g.strokeStyle = 'rgba(8,14,6,0.9)'; g.lineWidth = 3.6; g.stroke();
      g.strokeStyle = '#5cf064'; g.lineWidth = 1.8; g.stroke();
      g.globalAlpha = 1;
      break;
    }
    case 'ordAtk': {
      if (k > 0.55 && Math.floor(k * 11) % 2) break;   // (the blinks)
      const r = fx.r * (1 + 0.9 * Math.pow(1 - Math.min(1, k * 2.2), 2)), b = Math.max(4, fx.r * 0.5);
      g.globalAlpha = k < 0.8 ? 1 : (1 - k) / 0.2;
      g.beginPath();
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const cx = fx.x + sx * r, cy = fx.y + sy * r;
        g.moveTo(cx - sx * b, cy); g.lineTo(cx, cy); g.lineTo(cx, cy - sy * b);
      }
      g.moveTo(fx.x - 2.5, fx.y); g.lineTo(fx.x + 2.5, fx.y); g.moveTo(fx.x, fx.y - 2.5); g.lineTo(fx.x, fx.y + 2.5);
      g.lineJoin = 'miter';
      // (a black edge, a light rim and a red core: it reads over red Soviet armour and over snow alike)
      g.strokeStyle = 'rgba(10,3,2,0.95)'; g.lineWidth = 4.6; g.stroke();
      g.strokeStyle = '#ffe8d2'; g.lineWidth = 2.8; g.stroke();
      g.strokeStyle = '#ff2a1a'; g.lineWidth = 1.3; g.stroke();
      g.globalAlpha = 1;
      break;
    }
    case 'warn': {
      // A General Rank cue on the ground (rank.js genWarn): an area or corridor with the seconds left before the first hit. Drawn in
      // ui.js's overlay pass, over the raised ground, units and the explosions of the fighting. Made to read on a phone over any ground:
      // a dark outer edge under a solid bright edge, a turning dashed inner edge, a pulsing fill, hazard ticks pointing in, a crosshair
      // and the count in a dark pill. Red: a strike; blue: Electronic Suppression; green: a repair; amber: a Forward Exit opening.
      const col = fx.kind === 'heal' ? '120,230,140' : fx.kind === 'emp' ? '120,190,255' : fx.kind === 'exit' ? '235,200,120' : '255,64,40';
      const threat = !fx.kind || fx.kind === 'emp';
      const pulse = 0.5 + 0.5 * Math.sin(fx.t * 9), fade = Math.min(1, (fx.life - fx.t) / 0.6), left = fx.lead ? fx.lead - fx.t : 0;
      const ca = Math.cos(fx.a || 0), sa = Math.sin(fx.a || 0), L = (fx.len || 0) / 2, W = (fx.wid || 0) / 2;
      const shape = (k) => {   // k: 1 the edge, below 1 an inner edge
        g.beginPath();
        if (fx.shape === 'line') {
          const l = L * k + (k < 1 ? 0 : 0), w = W * k;
          g.moveTo(fx.x - ca * l + sa * w, fx.y - sa * l - ca * w); g.lineTo(fx.x + ca * l + sa * w, fx.y + sa * l - ca * w);
          g.lineTo(fx.x + ca * l - sa * w, fx.y + sa * l + ca * w); g.lineTo(fx.x - ca * l - sa * w, fx.y - sa * l + ca * w); g.closePath();
        } else g.ellipse(fx.x, fx.y, fx.r * k, fx.r * k, 0, 0, Math.PI * 2);
      };
      g.save();
      g.globalAlpha = fade;
      shape(1);
      g.fillStyle = `rgba(${col},${left > 0 ? 0.16 + 0.12 * pulse : 0.1})`; g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 5; g.stroke();
      g.strokeStyle = `rgba(${col},${0.85 + 0.15 * pulse})`; g.lineWidth = 2.4; g.stroke();
      if (WARN_LINE.on) {   // (round 4 A/B: a thin light line just inside the coloured edge, for brightness contrast in daylight)
        const kIn = 1 - 2.6 / Math.max(8, fx.shape === 'line' ? W : fx.r);
        shape(kIn); g.strokeStyle = 'rgba(255,246,232,0.95)'; g.lineWidth = 1.1; g.stroke();
      }
      shape(0.82);
      g.setLineDash([7, 5]); g.lineDashOffset = -fx.t * 14;
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2.6; g.stroke();
      g.strokeStyle = `rgba(${col},0.9)`; g.lineWidth = 1.2; g.stroke();
      g.setLineDash([]);
      if (threat) {   // hazard ticks pointing in, and a crosshair at the aim point
        g.lineCap = 'round';
        const ticks = fx.shape === 'line'
          ? [[-L, 0, ca, sa], [L, 0, -ca, -sa], [0, -W, -sa, ca], [0, W, sa, -ca]].map(([u, w, dx, dy]) => [fx.x + ca * u - sa * w, fx.y + sa * u + ca * w, dx, dy])
          : [0, 1, 2, 3].map((q) => { const a = q * Math.PI / 2 + Math.PI / 4; return [fx.x + Math.cos(a) * fx.r, fx.y + Math.sin(a) * fx.r, -Math.cos(a), -Math.sin(a)]; });
        const tl = 9 + 3 * pulse;
        for (const [tx, ty, dx, dy] of ticks) {
          g.beginPath(); g.moveTo(tx - dx * 3, ty - dy * 3); g.lineTo(tx + dx * tl, ty + dy * tl);
          g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 5; g.stroke();
          g.strokeStyle = `rgb(${col})`; g.lineWidth = 2.6; g.stroke();
        }
        const c = 7;
        g.beginPath(); g.moveTo(fx.x - c, fx.y); g.lineTo(fx.x + c, fx.y); g.moveTo(fx.x, fx.y - c); g.lineTo(fx.x, fx.y + c);
        g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 4; g.stroke();
        g.strokeStyle = `rgb(${col})`; g.lineWidth = 1.8; g.stroke();
      }
      if (left > 0) {
        // (upright on the screen, whatever the view's turn and tilt: drawn at the aim point's place on the screen, at the view's scale)
        const txt = String(Math.ceil(left)), m = g.getTransform(), pt = { x: m.a * fx.x + m.c * fx.y + m.e, y: m.b * fx.x + m.d * fx.y + m.f }, k = Math.hypot(m.a, m.b) || 1;
        g.setTransform(k, 0, 0, k, pt.x, pt.y - (threat ? 18 * k : 0));
        g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const w = Math.max(22, g.measureText(txt).width + 12);
        g.fillStyle = 'rgba(0,0,0,0.8)';
        g.beginPath(); if (g.roundRect) g.roundRect(-w / 2, -11, w, 22, 6); else g.rect(-w / 2, -11, w, 22); g.fill();
        g.strokeStyle = `rgba(${col},0.95)`; g.lineWidth = 1.4; g.stroke();
        g.fillStyle = '#fff'; g.fillText(txt, 0, 1);
      }
      g.restore();
      break;
    }
    case 'ring': {
      g.globalAlpha = 1 - k;
      g.strokeStyle = fx.color; g.lineWidth = 1;
      const rr = 3 + k * 9;
      g.strokeRect(Math.round(fx.x - rr), Math.round(fx.y - rr * 0.7), Math.round(rr * 2), Math.round(rr * 1.4));
      g.globalAlpha = 1;
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Sidebar cameos: close-up renders of each unit and structure
// ---------------------------------------------------------------------------
const cameoCache = new Map();
// variant: 1 for a teammate's second colour (team.variant). It is set here, not left to whatever
// was drawn last, and is part of the cache key (before, a co-op player's sidebar mixed both colours).
// Transport rotors: [forward of the middle, hub height (voxels), radius (px), blades, turning way]; other helicopters have one.
const ROTORS = { chinook: [[14, 11.5, 15, 3, 1], [-17, 14.5, 15, 3, -1]], halo: [[1, 14.5, 21, 8, 1]] };
function cameoURL(type, faction, variant) {
  const v = variant | 0, key = type + faction + v;
  if (cameoCache.has(key)) return cameoCache.get(key);
  if (type.startsWith('wl:')) return wallCameo(type.slice(3), faction, key);
  if (type.startsWith('as:')) type = faction === 'soviets' ? 'halo' : 'chinook';   // Air Assault: the side's transport (key kept apart)
  const keep = drawVar; drawVar = v;
  try { return makeCameo(type, faction, key); } finally { drawVar = keep; }
}
// A cameo's model: the voxel model, its turn and its scale in a W x H picture (makeCameo, tabCameoURL).
function cameoModel(type, faction, W, H) {
  const pal = palFor(faction);
  let mdl, angle = -0.55, scale;
  const power = type.startsWith('pw:') && type.slice(3);
  if (power && POWERS[power] && POWERS[power].icon) {   // General Rank's own powers (rank.js): a unit or structure stands for it
    const ic = POWERS[power].icon;
    if (BUILD_DEFS[ic]) mdl = STRUCTURES[ic](pal, faction, true); else mdl = cameoModel(ic, faction, W, H).mdl;
    scale = BUILD_DEFS[ic] ? 0.75 : 1.6;
  } else if (power) {
    mdl = power === 'spy' ? (faction === 'soviets' ? il76Model(pal, true) : sr71Model(pal)) : power === 'para' ? (faction === 'allies' ? c130Model(pal) : il76Model(pal)) : power === 'bomb' ? (faction === 'allies' ? b1Model(pal) : tu22Model(pal)) : power === 'cas' ? (faction === 'allies' ? a10Model(pal) : su25Model(pal)) : cargoModel(pal, power === 'bomb');
    scale = power === 'spy' ? (faction === 'soviets' ? 1.05 : 1.3) : power === 'cas' ? 1.4 : 1.05;
  } else if (BUILD_DEFS[type]) {
    mdl = STRUCTURES[type](pal, faction, true);
    angle = 0;
    const d = BUILD_DEFS[type], fw = d.w * CELL + 4, fh = d.h * CELL + mdl.d * VK;
    scale = Math.min(1.3, (W - 2) / fw, (H - 2) / fh);
  } else {
    const d = UNIT_DEFS[type];
    const rv = rebelVeh(type, faction);
    if (rv) mdl = rv.cameo ? rv.cameo(pal) : rv.hull(pal, { def: d, load: 0 });
    else if (d.cls === 'inf') mdl = infModel(pal, faction, d.look || type, d.setup ? 5 : 0);   // the MG Team shown set up
    else if (d.draw === 'tank') mdl = tankHull(pal, d.size);
    else if (d.draw === 'jeep') mdl = jeepModel(pal);
    else if (d.draw === 'pickup') mdl = pickupModel(pal);
    else if (d.draw === 'rtruck') mdl = rtruckModel(pal);
    else if (d.draw === 'apc') mdl = type === 'btr' ? btrHull(pal) : apcHull(pal);
    else if (d.draw === 'harv') mdl = harvModel(pal, true);
    else if (d.draw === 'fob') mdl = fobModel(pal);
    else if (d.draw === 'mcv') mdl = mcvModel(pal);
    else if (d.draw === 'arty') mdl = artyModel(pal);
    else if (d.draw === 'v2') mdl = v2Model(pal, true, 1);   // shown raised
    else if (d.draw === 'sandstorm') mdl = sandstormModel(pal, true, 0.67);
    else if (d.draw === 'ship') mdl = shipWhole(pal, type);   // (with its gun on)
    else if (d.fly === 'heli') mdl = type === 'hind' ? hindModel(pal) : type === 'comanche' ? comancheModel(pal, 1) : type === 'chinook' ? chinookModel(pal) : type === 'halo' ? haloModel(pal) : heliModel(pal);   // (the Comanche with its bays open)
    else mdl = jetModel(pal, type === 'mig');
    scale = d.setup && d.cls === 'inf' ? 2 : d.cls === 'inf' ? 3.2 : d.fly === 'jet' ? 1.75 : d.lift ? 1.3 : d.fly ? 1.7 : d.naval ? (d.size.len > 36 ? 1.35 : 1.55) : d.size && d.size.len > 22 ? 1.9 : 2.3;
  }
  return { mdl, angle, scale, power, pal };
}
function makeCameo(type, faction, key) {
  // (remaster prototype, ?remaster=sidebar: the same picture drawn at 2x, so the browser shrinks it smoothly at 1x and shows
  // every pixel on a 2x screen; the models rendered at twice the scale, the rest of the drawing scaled with them)
  const X2 = RM.sidebar ? 2 : 1;
  const W = 64, H = 48, c = mkCanvas(W * X2, H * X2), g = c.getContext('2d');
  if (X2 > 1) g.scale(X2, X2);
  const grd = g.createLinearGradient(0, 0, 0, H);
  const wet = (UNIT_DEFS[type] && UNIT_DEFS[type].naval) || (BUILD_DEFS[type] && BUILD_DEFS[type].water);   // ships and yards: on water
  grd.addColorStop(0, '#26313b'); grd.addColorStop(0.5, '#46525c'); grd.addColorStop(0.52, wet ? '#35607a' : '#4c5530'); grd.addColorStop(1, wet ? '#1a3346' : '#262c16');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const { mdl, angle, scale, power, pal } = cameoModel(type, faction, W, H);
  const s = renderVox(mdl, angle, { scale: scale * X2, shadow: false }), sw = s.img.width / X2, shh = s.img.height / X2;
  const dx = Math.round((W - sw) / 2), dy = Math.round((H - shh) / 2 + (BUILD_DEFS[type] ? 0 : 3) - (power ? 6 : 0));
  g.drawImage(s.img, dx, dy, sw, shh);
  if (power === 'para') {
    for (const [x, y] of [[14, 36], [30, 40], [46, 35]]) {
      g.fillStyle = '#e4ddc6'; g.beginPath(); g.ellipse(x, y - 5, 6, 4, 0, Math.PI, 0); g.fill();
      g.strokeStyle = '#3a352c'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x, y + 1); g.lineTo(x + 5, y - 5); g.stroke();
      g.fillStyle = '#2c3020'; g.fillRect(x - 1, y, 2, 4);
    }
  } else if (power === 'bomb') {
    g.fillStyle = '#1d1f18';
    for (const [x, y] of [[22, 34], [30, 39], [38, 44]]) { g.fillRect(x - 1, y - 3, 3, 6); g.fillStyle = '#5a5c4c'; g.fillRect(x - 1, y - 3, 1, 3); g.fillStyle = '#1d1f18'; }
  } else if (power && POWERS[power] && POWERS[power].fac) {   // a General Rank power: a mark of what it does in the corner
    const P = POWERS[power], col = power === 'suppress' ? '#78bfff' : power === 'erepair' || power === 'fieldshop' ? '#78e68c' : power === 'screen' ? '#a8c8a0' : power === 'tunnel' || power === 'fwdexit' ? '#ebc878' : '#ff5a3c';
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(W - 17, H - 15, 15, 13);
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.5;
    if (power === 'erepair' || power === 'fieldshop') { g.fillRect(W - 11, H - 13, 3, 9); g.fillRect(W - 14, H - 10, 9, 3); }
    else if (power === 'suppress') { g.beginPath(); g.moveTo(W - 10, H - 14); g.lineTo(W - 14, H - 8); g.lineTo(W - 9, H - 8); g.lineTo(W - 12, H - 3); g.stroke(); }
    else if (power === 'screen') { g.beginPath(); g.ellipse(W - 9.5, H - 8.5, 5, 3, 0, 0, Math.PI * 2); g.stroke(); g.fillRect(W - 10.5, H - 9.5, 2, 2); }
    else if (power === 'tunnel' || power === 'fwdexit') { g.beginPath(); g.arc(W - 9.5, H - 4, 5, Math.PI, 0); g.stroke(); if (power === 'fwdexit') { g.fillRect(W - 10.5, H - 14, 2, 5); } }
    else { g.beginPath(); g.arc(W - 9.5, H - 8.5, 4.5, 0, Math.PI * 2); g.stroke(); g.fillRect(W - 10.5, H - 9.5, 2, 2); if (P.shells && P.shells[0] > 30) g.strokeRect(W - 16, H - 14, 13, 11); }
  } else if (power === 'spy') {
    g.strokeStyle = 'rgba(160,230,140,0.7)'; g.lineWidth = 1;
    g.beginPath(); g.arc(W / 2, H / 2 + 8, 12, 0.2, Math.PI - 0.2); g.stroke();
  }
  // Tanks get their turret in the cameo too.
  const d = !power && UNIT_DEFS[type];
  if (d && (rebelVeh(type, faction) ? rebelVeh(type, faction).turret : (d.draw === 'tank' || d.draw === 'jeep' || d.draw === 'pickup' || d.draw === 'rtruck' || d.draw === 'apc'))) {
    const tm = rebelVeh(type, faction) ? rebelVeh(type, faction).turret(pal) : d.draw === 'tank' ? tankTurret(pal, d.size) : d.draw === 'apc' ? (type === 'btr' ? btrTurret(pal, 0) : apcTurret(pal, 0)) : cameoGun(d, pal);
    const ts = renderVox(tm, angle, { scale: scale * X2, shadow: false });
    const z = turretZ(d) * VK * scale, off = turretOff(d) * scale;
    const ox = dx - s.ox * scale, oy = dy - s.oy * scale, r2 = (v) => Math.round(v * X2) / X2;
    g.drawImage(ts.img, r2(ox + Math.cos(angle) * off + ts.ox * scale), r2(oy + Math.sin(angle) * off - z + ts.oy * scale), ts.img.width / X2, ts.img.height / X2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeRect(0.5, 0.5, W - 1, H - 1);
  const url = c.toDataURL();
  cameoCache.set(key, url);
  return url;
}

// A cameo's turret for the light trucks: the Skirmisher's own gun, the Radar Truck's antenna, else the jeep's MG.
const cameoGun = (d, pal) => (d.draw === 'pickup' ? pickupGunModel(pal) : d.draw === 'rtruck' ? rtruckAntennaModel(pal) : mgModel(pal));
// The tabbed sidebar's cards (PC test build, ui.js TABS_ON): a wider, brighter picture of a unit or structure on a quiet
// background, the model as large as the picture allows and centred, drawn at twice the size so it stays sharp shrunk to
// the card (owner, 2026-12-04: "larger, brighter, easier to recognise"). 88 x 44: the card's picture area is about 2:1.
// Walls and powers keep the ordinary cameo.
function tabCameoURL(type, faction, variant, head) {
  if (!BUILD_DEFS[type] && !UNIT_DEFS[type]) return cameoURL(type, faction, variant);
  const v = variant | 0, key = 'tab:' + type + faction + v + (head ? 'h' : '');
  if (cameoCache.has(key)) return cameoCache.get(key);
  const keep = drawVar; drawVar = v;
  try {
    const W = 88, H = 44, X = 2, c = mkCanvas(W * X, H * X), g = c.getContext('2d');
    g.scale(X, X);
    const wet = (UNIT_DEFS[type] && UNIT_DEFS[type].naval) || (BUILD_DEFS[type] && BUILD_DEFS[type].water);
    const bg = g.createRadialGradient(W / 2, H * 0.62, 4, W / 2, H * 0.55, W * 0.62);
    bg.addColorStop(0, wet ? '#3d5a6c' : '#4a5258'); bg.addColorStop(1, wet ? '#182a36' : '#1d2124');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    let { mdl, angle, scale, pal } = cameoModel(type, faction, W, H);
    // as large as the picture allows: measured once at the usual scale, then drawn to fit (a margin round it)
    const probe = renderVox(mdl, angle, { scale, shadow: false });
    const fit = Math.min((W - 8) / probe.img.width, (H - 5) / probe.img.height, BUILD_DEFS[type] ? 1.25 : 1.6);
    scale *= fit;
    const s = renderVox(mdl, angle, { scale: scale * X, shadow: false }), sw = s.img.width / X, shh = s.img.height / X;
    const dx = Math.round((W - sw) / 2), dy = Math.round((H - shh) / 2 + (BUILD_DEFS[type] ? 0 : 1));
    g.fillStyle = 'rgba(0,0,0,0.32)'; g.beginPath(); g.ellipse(W / 2, dy + shh * 0.86, sw * 0.42, Math.max(3, shh * 0.14), 0, 0, Math.PI * 2); g.fill();
    if ('filter' in g) g.filter = 'brightness(1.2) saturate(1.12) contrast(1.04)';
    g.drawImage(s.img, dx, dy, sw, shh);
    // (head: a defence's turning weapon head on its base, as the battlefield draws it; the PC HUD round 4's portrait fallback
    // only, Phase 2.1: the plain picture showed the Gun Turret's and AA Gun's bases alone)
    const hd = head && BUILD_DEFS[type] && typeof HEADS !== 'undefined' && type !== 'sam' && HEADS[type];
    if (hd) {
      const hs = renderVox(hd[0](pal), 0.5, { scale: scale * X, shadow: false }), ox = dx - s.ox * scale, oy = dy - s.oy * scale;
      const r = angle + VIEW.rot, px = (hd[1] * Math.cos(r) - hd[2] * Math.sin(r)) * scale, py = ((hd[1] * Math.sin(r) + hd[2] * Math.cos(r)) * VIEW.F - hd[3] * VK) * scale;   // (the pivot, projected as renderVox does)
      g.drawImage(hs.img, Math.round((ox + px + hs.ox * scale) * X) / X, Math.round((oy + py + hs.oy * scale) * X) / X, hs.img.width / X, hs.img.height / X);
    }
    const d = UNIT_DEFS[type];
    if (d && (rebelVeh(type, faction) ? rebelVeh(type, faction).turret : (d.draw === 'tank' || d.draw === 'jeep' || d.draw === 'pickup' || d.draw === 'rtruck' || d.draw === 'apc'))) {
      const tm = rebelVeh(type, faction) ? rebelVeh(type, faction).turret(pal) : d.draw === 'tank' ? tankTurret(pal, d.size) : d.draw === 'apc' ? (type === 'btr' ? btrTurret(pal, 0) : apcTurret(pal, 0)) : cameoGun(d, pal);
      const ts = renderVox(tm, angle, { scale: scale * X, shadow: false });
      const z = turretZ(d) * VK * scale, off = turretOff(d) * scale;
      const ox = dx - s.ox * scale, oy = dy - s.oy * scale, r2 = (n) => Math.round(n * X) / X;
      g.drawImage(ts.img, r2(ox + Math.cos(angle) * off + ts.ox * scale), r2(oy + Math.sin(angle) * off - z + ts.oy * scale), ts.img.width / X, ts.img.height / X);
    }
    if ('filter' in g) g.filter = 'none';
    const url = c.toDataURL();
    cameoCache.set(key, url);
    return url;
  } finally { drawVar = keep; }
}

// ---------------------------------------------------------------------------
// Walls and gates in the iso view: each piece is built from boxes (a post in the middle of its cell and an arm toward each
// joined neighbour) drawn as solid prisms, back to front, with only the faces turned to the camera. ui.js sorts each cell
// in with the units (kind 'wall') and calls drawWallIso on the view canvas.
const WALL_LOOK = {
  1: { h: 6.5, a: 4, top: '#c2ae80', side: '#86754d', seam: '#5e5034' },      // sandbags: two courses of sacks
  3: { h: 13, a: 5, top: '#a7a7a0', side: '#85857e', seam: '#686862' },     // concrete
};
const WALL_DIAG = [[1, -1, 16], [1, 1, 32], [-1, 1, 64], [-1, -1, 128]];   // diagonal joins (ui.js sets them in the mask)
// Sandbags and concrete walls (not gates, which open and close, nor wire) are drawn once per look into a small picture and that is drawn after: zoomed out
// over a big battle, making every wall's faces and edges again each frame was several ms (owner's PC, 2026-11-22). A look:
// the type, the sides it joins, damaged or not, the owner's colour (concrete), the sacks' shades (sandbags: by cell, 5
// patterns), and the view's turn and squash (the transform's linear part).
const wallIsoPics = new Map();
function drawWallIso(g, e) {
  if (e.id !== 1 && e.id !== 3 || typeof document === 'undefined') { drawWallIsoLive(g, e); return; }   // (barbed wire's thin coils stay live: in a picture they came out faint)
  const tf = g.getTransform(), mx = e.cx * CELL + CELL / 2, my = e.cy * CELL + CELL / 2;
  const key = e.id + '|' + e.mask + '|' + (e.hurt ? 1 : 0) + '|' + (e.id === 1 ? e.c % 5 : '') + '|' + (e.id === 3 ? e.col : '') + '|'
    + tf.a.toFixed(3) + ',' + tf.b.toFixed(3) + ',' + tf.c.toFixed(3) + ',' + tf.d.toFixed(3);
  let P = wallIsoPics.get(key);
  if (!P) {
    // Its box on the screen: the cell's corners from the ground to above the tallest wall.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const h of [0, 26 * VK]) {
      const [wx, wy] = liftPt(mx + x * CELL * 0.75, my + y * CELL * 0.75, h), X = tf.a * (wx - mx) + tf.c * (wy - my), Y = tf.b * (wx - mx) + tf.d * (wy - my);   // (from the cell's middle)
      x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y);
    }
    const ox = Math.ceil(-x0) + 2, oy = Math.ceil(-y0) + 2, c = mkCanvas(Math.ceil(x1 - x0) + 5, Math.ceil(y1 - y0) + 5), cg = c.getContext('2d');
    cg.setTransform(tf.a, tf.b, tf.c, tf.d, ox - (tf.a * mx + tf.c * my), oy - (tf.b * mx + tf.d * my));   // (mx, my) at (ox, oy)
    drawWallIsoLive(cg, e);
    if (wallIsoPics.size > 3000) wallIsoPics.clear();
    wallIsoPics.set(key, P = { c, ox, oy });
  }
  const X = tf.a * mx + tf.c * my + tf.e, Y = tf.b * mx + tf.d * my + tf.f;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const up = g.upright; g.upright = false;
  g.drawImage(P.c, Math.round(X - P.ox), Math.round(Y - P.oy));
  g.upright = up; g.restore();
}
function drawWallIsoLive(g, e) {
  const tf = g.getTransform();
  const S = (x, y, h) => { const [wx, wy] = liftPt(x, y, h); return [tf.a * wx + tf.c * wy + tf.e, tf.b * wx + tf.d * wy + tf.f]; };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${Math.round(((n >> 16) & 255) * k)},${Math.round(((n >> 8) & 255) * k)},${Math.round((n & 255) * k)})`; };
  const poly = (pts, fill, stroke) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); } };
  // A box from (x0, y0) to (x1, y1) on the ground, from height z0 to z1; colours as #rrggbb, k darkens (a battered piece).
  // A solid prism over a convex outline of ground points (any order round it), from height z0 to z1.
  const prism = (pts, z0, z1, top, side, edge, k = 1) => {
    edge = edge && shade(edge, k);
    const ox = pts.reduce((a, p) => a + p[0], 0) / pts.length, oy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      let nx = b[1] - a[1], ny = a[0] - b[0];
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      if (nx * ((a[0] + b[0]) / 2 - ox) + ny * ((a[1] + b[1]) / 2 - oy) < 0) { nx = -nx; ny = -ny; }   // outward
      if (nx * VIEW.s + ny * VIEW.c <= 0.01) continue;   // only the faces turned to the camera
      poly([S(a[0], a[1], z0), S(b[0], b[1], z0), S(b[0], b[1], z1), S(a[0], a[1], z1)], shade(side, k * (nx - ny > 0.01 ? 0.92 : 0.78)), edge);
    }
    poly(pts.map((p) => S(p[0], p[1], z1)), shade(top, k), edge);
  };
  const box = (x0, y0, x1, y1, z0, z1, top, side, edge, k) => prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, top, side, edge, k);
  const bx = e.cx * CELL, by = e.cy * CELL, mx = bx + CELL / 2, my = by + CELL / 2, m = e.mask;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const up = g.upright; g.upright = false;
  // Parts: the middle and an arm to each joined side, drawn furthest first.
  // A diagonal piece (joined only at its corners) has a post turned to lie along the wall and an arm to each joined corner,
  // so a run of them is one straight wall in the iso view. Diagonal outlines are given as point lists.
  const diag = m & 240, h2 = Math.SQRT1_2;
  const parts = (a, ins = 0) => {
    const out = [];
    if (diag) out.push([[mx + a * Math.SQRT2, my], [mx, my + a * Math.SQRT2], [mx - a * Math.SQRT2, my], [mx, my - a * Math.SQRT2]]);
    else out.push([mx - a, my - a, mx + a, my + a]);
    const s0 = diag ? 0 : a;   // orthogonal arms start at the post's edge (or its middle beside a turned post)
    if (m & 1) out.push([mx - a, by + ins, mx + a, my - s0]);
    if (m & 8) out.push([bx + ins, my - a, mx - s0, my + a]);
    if (m & 2) out.push([mx + s0, my - a, bx + CELL - ins, my + a]);
    if (m & 4) out.push([mx - a, my + s0, mx + a, by + CELL - ins]);
    for (const [dx, dy, bit] of WALL_DIAG) if (m & bit) {
      const ex = mx + dx * (CELL / 2 - ins * h2), ey = my + dy * (CELL / 2 - ins * h2), px = -dy * h2 * a, py = dx * h2 * a;
      out.push([[mx + px, my + py], [ex + px, ey + py], [ex - px, ey - py], [mx - px, my - py]]);
    }
    return out;
  };
  const midOf = (p) => (typeof p[0] === 'number' ? [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2] : [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]);
  const byDepth = (list, key = (x) => x) => list.sort((p, q) => viewDepth(...midOf(key(p))) - viewDepth(...midOf(key(q))));   // furthest first
  const piece = (p, z0, z1, k) => (typeof p[0] === 'number' ? box(p[0], p[1], p[2], p[3], z0, z1, L.top, L.side, L.seam, k) : prism(p, z0, z1, L.top, L.side, L.seam, k));
  const L = WALL_LOOK[e.id];
  if (L) {
    const k = e.hurt ? 0.78 : 1;
    if (e.id === 1) {   // sandbags: a lower and an upper course, the upper a little narrower
      const hi = parts(L.a - 0.7, 0.7);
      const tone = (i, j) => k * (0.9 + 0.1 * (((e.c * 7 + i * 13 + j * 5) % 5) / 4));   // each sack a shade apart, fixed per cell
      for (const [p, i] of byDepth(parts(L.a).map((p, i) => [p, i]), (x) => x[0])) {
        piece(p, 0, L.h / 2, tone(i, 0));
        piece(typeof p[0] === 'number' ? [p[0] + 0.7, p[1] + 0.7, p[2] - 0.7, p[3] - 0.7] : hi[i], L.h / 2, L.h, tone(i, 1));
      }
    } else for (const p of byDepth(parts(L.a))) piece(p, 0, L.h, k);
    if (e.id === 3) {   // the owner's colour along the top
      g.strokeStyle = e.col; g.lineWidth = 1.5; g.beginPath();
      const a = S(mx, my, L.h);
      for (const [dx, dy, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8], ...WALL_DIAG]) if (m & bit) { const b = S(mx + dx * CELL / 2, my + dy * CELL / 2, L.h); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
      if (!m) { const b = S(mx + 2, my + 2, L.h); g.moveTo(a[0] - 2, a[1]); g.lineTo(b[0], b[1]); }
      g.stroke();
    }
  } else if (e.id === 2) {   // barbed wire: posts and loose coils along each arm
    const ends = [[mx, my]];
    for (const [dx, dy, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8], ...WALL_DIAG]) if (m & bit) ends.push([mx + dx * CELL / 2, my + dy * CELL / 2]);
    if (ends.length === 1) ends.push([mx - 8, my], [mx + 8, my]);
    g.strokeStyle = e.hurt ? 'rgba(110,106,98,0.8)' : 'rgba(170,166,154,0.85)'; g.lineWidth = 0.7;
    for (let i = 1; i < ends.length; i++) {
      const [x0, y0] = ends[0], [x1, y1] = ends[i];
      for (let j = 0; j <= 4; j++) {
        const t = j / 4, [cx, cy] = S(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 4);
        g.beginPath(); g.ellipse(cx + (j % 2 ? 0.8 : -0.8), cy, 3.4, 3.8, 0.3, 0, 7); g.stroke();
      }
    }
    for (const [x, y] of ends) box(x - 0.8, y - 0.8, x + 0.8, y + 0.8, 0, 9, '#4a4036', '#3a3328');
  } else {   // a gate: concrete pylons at its ends, a ribbed steel barrier between them that sinks into the ground to open
    // Along the gate: d (unit, from its first cell to its last), across: n. A diagonal gate's cells are CELL x sqrt 2 long
    // along it (corner to corner), so it runs straight on into a diagonal wall.
    const cs = gateCells(e.c), one = cs.length === 1, A = cs[0], B = cs[cs.length - 1];
    const sx = one ? (e.id === 5 ? 0 : 1) : Math.sign(cellX(B) - cellX(A)), sy = one ? (e.id === 5 ? 1 : 0) : Math.sign(cellY(B) - cellY(A));
    const dl = Math.hypot(sx, sy), dx = sx / dl, dy = sy / dl;
    const half = (dx && dy ? CELL * Math.SQRT2 : CELL) / 2;
    const end = e.id === 6 || one, rise = 2 + 9 * (1 - e.open / GATE_STEPS);
    // The outline from s0 to s1 along the gate (0 = this cell's middle), a either side of the line.
    const alongD = (dx, dy, s0, s1, a) => [[mx + dx * s0 - dy * a, my + dy * s0 + dx * a], [mx + dx * s1 - dy * a, my + dy * s1 + dx * a],
      [mx + dx * s1 + dy * a, my + dy * s1 - dx * a], [mx + dx * s0 + dy * a, my + dy * s0 - dx * a]];
    const along = (s0, s1, a) => alongD(dx, dy, s0, s1, a);
    // The barrier runs over the middle and halfway into each end, toward the middle.
    const first = A === e.c, last = B === e.c;
    const s0 = one ? 4 - half : first ? 0 : -half, s1 = one ? half - 4 : last ? 0 : half;
    const barrier = () => prism(along(s0, s1, 1.6), 0, rise, '#c9b23a', '#7c7d78', '#4a4b47');
    const pylons = one ? [2 - half, half - 2] : end ? [0] : [];
    const midP = (p) => [p.reduce((t, q) => t + q[0], 0) / 4, p.reduce((t, q) => t + q[1], 0) / 4];
    const pyl = pylons.map((u) => along(u - 4, u + 4, 4));
    // An end with wall next to it (any of its eight neighbours but the gate's own cells, a corner neighbour only when the two
    // cells between are open, as ui.js joins it): a stub of that wall from the pylon out to the cell's edge or corner, so the
    // wall runs into it, whichever way it comes (a gate on a bend in a wall).
    const stubs = [];
    if (!one && end) for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) {
      const nx = e.cx + ox, ny = e.cy + oy;
      if (!inMap(nx, ny) || cs.includes(idx(nx, ny))) continue;
      if (ox && oy && (G.wall[idx(nx, e.cy)] || G.wall[idx(e.cx, ny)])) continue;
      const wid = G.wall[idx(nx, ny)], SL = WALL_LOOK[wid];
      if (!SL) continue;
      const l = Math.hypot(ox, oy), ux = ox / l, uy = oy / l, reach = (CELL / 2) * l;
      stubs.push([alongD(ux, uy, 3, reach, SL.a), SL, [ux, uy, 3, reach], wid]);
    }
    const items = [...pyl.map((p) => ['p', p]), ...stubs.map((t) => ['s', ...t]), ['b']].sort((a, b) => (a[0] === 'b' ? viewDepth(mx, my) : viewDepth(...midP(a[1])))
      - (b[0] === 'b' ? viewDepth(mx, my) : viewDepth(...midP(b[1]))));
    for (const [kind, p, SL, span, wid] of items) {
      if (kind === 'b') { if (s1 > s0) barrier(); continue; }
      if (kind === 's') {
        prism(p, 0, SL.h, SL.top, SL.side, SL.seam, e.hurt ? 0.78 : 1);
        if (wid === 3) {   // concrete: the owner's colour along the top, as on the wall
          const [ux, uy, r0, r1] = span, a = S(mx + ux * r0, my + uy * r0, SL.h), b = S(mx + ux * r1, my + uy * r1, SL.h);
          g.strokeStyle = e.col; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        }
        continue;
      }
      prism(p, 0, 17, '#a9a9a2', '#8a8a84', '#5c5c57', e.hurt ? 0.8 : 1);
      const [lx, ly] = S(...midP(p), 17);
      g.fillStyle = e.open > 0 ? '#5ee060' : '#f0a020'; g.fillRect(Math.round(lx - 1.5), Math.round(ly - 1.5), 3, 3);   // its lamp
      g.fillStyle = e.col; g.fillRect(Math.round(lx - 3), Math.round(ly + 3), 6, 2);   // the owner's colour
    }
  }
  g.upright = up; g.restore();
}
