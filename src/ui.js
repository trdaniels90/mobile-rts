'use strict';
// Rendering, input, sidebar and menus.
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const radar = $('radar'), rctx = radar.getContext('2d');
  const view = mkCanvas(64, 64), vctx = view.getContext('2d');
  const softCv = {};   // (draw's soft layers for WebGL: the edge's haze and mist)
  // One pixel per cell: remade when a battle is on a map of another size (afterNewWorld).
  let shroudCanvas, sctx, shroudImg, miniTerrain, mtctx;
  const mapPictures = () => {
    if (shroudCanvas && shroudCanvas.width === MAP) return;
    shroudCanvas = mkCanvas(MAP, MAP); sctx = shroudCanvas.getContext('2d'); shroudImg = sctx.createImageData(MAP, MAP);
    miniTerrain = mkCanvas(MAP, MAP); mtctx = miniTerrain.getContext('2d');
  };
  mapPictures();
  const ui = {
    sidebar: $('sidebar'), credits: $('credits'), powerBar: $('powerBar'), topstrip: $('topstrip'),
    stripL: $('stripL'), stripR: $('stripR'), strips: document.querySelector('.sb-strips'),
    autoBtn: $('autoBtn'), allyBtn: $('allyBtn'), giveBtn: $('giveBtn'), returnBtn: $('returnBtn'), autoLabel: document.querySelector('#autoBtn small'), menuBtn: $('menuBtn'), clock: $('clock'),
    eva: $('eva'), selbar: $('selbar'), selName: $('selName'), selHp: $('selHp'), selBtns: $('selBtns'),
    placebar: $('placebar'), placeText: $('placeText'), placeOk: $('placeOk'), placeCancel: $('placeCancel'),
    menu: $('menu'), menuTitle: $('menuTitle'), menuSub: $('menuSub'),
    startBtn: $('startBtn'), resumeBtn: $('resumeBtn'), quitBtn: $('quitBtn'), boxBtn: $('boxBtn'),
  };
  const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  document.body.classList.toggle('touch', isTouch);
  document.body.classList.toggle('rm-side', !!RM.sidebar);   // (remaster prototype, ?remaster=sidebar: style.css body.rm-side)

  let W = 0, H = 0, DPR = 1, ZDPR = 1;           // game view size in CSS px
  const cam = { x: 0, y: 0, z: 1.5 };
  let faction = 'allies', diffKey = 'normal', boxMode = false;
  try {
    faction = localStorage.getItem('ps-faction') || 'allies';
    diffKey = localStorage.getItem('ps-diff') || 'normal';
  } catch (_) {}
  if (!FACTIONS[faction]) faction = 'allies';
  if (!DIFFICULTY[diffKey]) diffKey = 'normal';
  // Which side the human plays: 0, or 1 with ?side=1 in the address (for testing "either side
  // can be you" ahead of PvP; the computer takes the other).
  let mySide = 0;
  try { if (new URLSearchParams(location.search).get('side') === '1') mySide = 1; } catch (_) {}


  // ---------------------------------------------------------------------------
  // EVA messages
  // ---------------------------------------------------------------------------
  function eva(msg) {
    Sound.say(msg);
    if (/complete|ready/i.test(msg)) Sound.play('ready');
    // No text on screen (owner, 2026-12-02): the announcer is heard only. The #eva line stays hidden.
  }
  // Lines the player can trigger over and over by tapping: at most once every few seconds.
  const calmUntil = {};
  function evaCalm(msg, secs) {
    const now = performance.now();
    if (now < (calmUntil[msg] || 0)) return;
    calmUntil[msg] = now + secs * 1000;
    eva(msg);
  }
  hooks.eva = eva;
  hooks.gameOver = (won) => {
    const rp = Replay.finish();   // (the recording, kept for Save replay)
    Report.end(won);
    if (mission) { SaveGame.clear(); mission = false; }
    const vs = online, how = G.over.how;
    const ending = how === 'quit' ? (won ? ' · they surrendered' : ' · you surrendered') : how === 'left' ? (won ? ' · they left' : ' · you left') : how === 'out' ? ' · your side was beaten' : '';
    setTimeout(async () => {
      G.paused = true;
      await rp;
      const extra = [];
      const board = won && !G.mapViewUsed && (vs ? vs.coop === 'board' : !teamGame()) ? Leaderboard.nameBox(Report.score(vs ? Report.teamStats() : G.teams[G.me].stats, G.over.t, vs ? vs.diff : diffKey)) : null;
      if (board) extra.push(board);
      const keep = Replay.saveBox();
      if (keep) extra.push(keep);
      const box = extra.length ? document.createElement('div') : null;
      if (box) box.append(...extra);
      Debrief.open(won, {
        difficulty: vs && vs.spec ? 'Watched online · ' + G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.name || (t.isAI ? 'Computer' : 'Commander')).join(' & ') + ' won' : vs ? 'Online vs ' + vs.opponent + ending : G.spectate ? 'AI vs AI · ' + FACTIONS[G.teams.find((t) => t.ally === G.over.winner).faction].name + ' won' : DIFFICULTY[diffKey].label,
        // a win against the computer goes on the leaderboard: a 1 v 1 skirmish, or two-player online co-op (its own
        // board, scored as a team; three-player co-op has none yet)
        extra: box,
        // same side and difficulty; online, back to the lobby page
        onRematch: vs ? () => { Net.rematch(); startGame(); showMenu('start'); Online.open(faction); } : G.spectate ? () => { endPlace(); startWatch(); hideMenu(); } : () => { endPlace(); startMission(); hideMenu(); },
        onNew: () => { if (vs) { Net.leave(); startGame(); } showMenu('start'); },
      });
      Sound.say(won ? 'Mission accomplished' : 'Mission failed');
    }, 2200);
  };
  // Battle sounds are louder on screen, fade with distance and pan left or right.
  // Screen shake from big explosions: full strength on screen, fading off it.
  let shakeAmp = 0;
  const calmMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  hooks.shake = (x, y, amp) => {
    if (calmMotion) amp *= 0.25;
    const hw = W / cam.z / 2, hh = H / cam.z / 2;
    [x, y] = toView(x, y);
    const d = Math.max(Math.abs((x - (cam.x + hw)) / hw), Math.abs((y - (cam.y + hh)) / hh));
    const k = d <= 1 ? 1 : Math.max(0, 1 - (d - 1) * 0.8);
    shakeAmp = Math.min(12, Math.max(shakeAmp, amp * k));
  };
  // Is a point on screen or near it (within half a screen)? For effects that only need making where they can be seen
  // (world.js plantSmoke), so a big base's plumes off screen cost nothing.
  hooks.nearView = (x, y) => {
    const hw = W / cam.z / 2, hh = H / cam.z / 2;
    [x, y] = toView(x, y);
    return Math.abs(x - (cam.x + hw)) < hw * 2 && Math.abs(y - (cam.y + hh)) < hh * 2 + 60;
  };
  hooks.sfx = (name, x, y) => {
    if (!G) return;
    const hw = W / cam.z / 2, hh = H / cam.z / 2;
    [x, y] = toView(x, y);
    const dx = (x - (cam.x + hw)) / hw, dy = (y - (cam.y + hh)) / hh;
    // d: 1 at the screen edge, 2 one screen beyond it, and so on. Off-screen fighting fades
    // but never goes silent, panned toward the side it is on.
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    const pan = d <= 1 ? dx * 0.6 : (dx / d) * 0.85;
    Sound.play(name, d <= 1 ? 1 : 1 / (1 + (d - 1) * 1.3), pan, d);
  };
  // Audio may only start after the player touches the page.
  // iOS only grants audio at the end of a touch or on a click, so listen for those too.
  const unlockAudio = () => Sound.unlock();
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, unlockAudio, { capture: true, passive: true });

  // ---------------------------------------------------------------------------
  // Layout & camera
  // ---------------------------------------------------------------------------
  function layout() {
    // Phones and tablets (a touch screen) draw at most 2 pixels a CSS pixel: an iPhone's 3 is 2.25 x the pixels for an
    // edge hard to see at arm's length, and the phone ran hot (owner, 2026-11-20). Desktops keep up to 3.
    const touch = touchScr = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    DPR = Math.min(window.devicePixelRatio || 1, (touch ? DPR_STEPS : PC_STEPS)[Math.max(dprStep, resFloor())]);   // (autoRes below may lower it)
    ZDPR = Math.min(window.devicePixelRatio || 1, (touch ? DPR_STEPS : PC_STEPS)[0]);   // (the zoom's steps: not moved by autoRes)
    if (DIAG.flags.dpr1) DPR = Math.min(DPR, 1); else if (DIAG.flags.dpr15) DPR = Math.min(DPR, 1.5);   // (diag.js isolation flags: the screen buffer only)
    const r = ui.sidebar.getBoundingClientRect(), top = Math.round(ui.topstrip.getBoundingClientRect().bottom);
    const portrait = window.innerHeight > window.innerWidth;
    W = portrait ? window.innerWidth : Math.max(100, Math.round(r.left));
    H = Math.max(100, (portrait ? Math.round(r.top) : window.innerHeight) - top);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    document.documentElement.style.setProperty('--gw', W + 'px');
    document.documentElement.style.setProperty('--gh', H + 'px');
    const rr = radar.getBoundingClientRect();
    // Resizing a canvas wipes it: in a busy battle the automatic resolution (below) steps down and the radar went black until
    // its next redraw (most of a second on a struggling phone). Only resize when the size changes, and keep the picture.
    const rw = Math.max(1, Math.round(rr.width * DPR)), rh = Math.max(1, Math.round(rr.height * DPR));
    if (rr.width >= 2 && (rw !== radar.width || rh !== radar.height)) {   // (not while folded away: setFold)
      let old = null;
      if (radar.width > 1 && radar.height > 1) { old = mkCanvas(radar.width, radar.height); old.getContext('2d').drawImage(radar, 0, 0); }
      radar.width = rw; radar.height = rh;
      if (old) { rctx.imageSmoothingEnabled = true; rctx.drawImage(old, 0, 0, rw, rh); }
    }
    clampCam();
  }
  window.addEventListener('resize', layout);
  // Phones (and computers, PC_STEPS): the drawing resolution follows how smoothly the battle runs (owner, 2026-11-21: "Do the automatic resolution on
  // phones", after a hot iPhone fell to 15-19 fps late in a 3 v 3 and everything filled in slowly). Over each AUTO_WIN ms of
  // battle (not paused, not loading), if more than AUTO_SLOW of the frames came over SLOW_MS apart it steps down a notch
  // (DPR_STEPS: 2, then 1.5, then 1 pixels a CSS pixel); once under AUTO_OK of them have for upWait ms, it steps back up.
  // Frames 33 ms apart (Low Power Mode's 30 fps) are not slow. Stepping down again soon after stepping up doubles upWait
  // (at most 5 minutes), so it does not flip back and forth. A new battle starts at 2. Fewer pixels: less for the graphics
  // to fill (heat), and the per-frame budgets for the ground, cliffs and sprites come round more often.
  // Computers too (owner, 2026-11-21: "it lags at full screen zooming out 3v3"; a 2560 x 1370 screen at 1.5x is 7.9 million
  // pixels a frame): PC_STEPS from the screen's own (at most 3) to 1.25 and 1, slow being frames over PC_SLOW_MS apart
  // (under about 40 a second: a computer is expected to run at 60 or more).
  // Big screens on big maps (owner, 2026-11-29: "Lower the resolution on big maps for big screens", after their Pro Max
  // was closed by iOS at the start of every 3 v AI on Lakeside, Berlin and Snowbound): a touch screen of BIG_SCREEN CSS
  // pixels or more (a Plus or Pro Max, an iPad) in a battle on a map over BIG_MAP cells a side draws at most at the second
  // step (1.5 pixels a CSS pixel): about 44% fewer pixels to fill each frame (heat) and smaller screen buffers.
  const BIG_SCREEN = 400000, BIG_MAP = 160;
  function resFloor() {
    if (!touchScr || !G || G.editing || typeof MAP === 'undefined' || MAP <= BIG_MAP) return 0;
    const sw = (screen && screen.width) || window.innerWidth, sh = (screen && screen.height) || window.innerHeight;
    return sw * sh >= BIG_SCREEN ? 1 : 0;
  }
  const DPR_STEPS = [2, 1.5, 1], PC_STEPS = [3, 1.25, 1], AUTO_WIN = 3000, SLOW_MS = 45, PC_SLOW_MS = 25, AUTO_SLOW = 0.25, AUTO_OK = 0.03, AUTO_UP = 20000;
  let touchScr = false, dprStep = 0, autoG = null, autoT0 = 0, autoN = 0, autoSlow = 0, autoGood = 0, autoUpAt = -1e9, upWait = AUTO_UP, autoPrev = 0;
  function autoRes(now, running) {
    const gap = now - autoPrev; autoPrev = now;
    if (G !== autoG) { autoG = G; upWait = AUTO_UP; autoGood = 0; autoT0 = 0; const f = resFloor(); if (dprStep !== f) { dprStep = f; layout(); } }
    if (!running || document.hidden || gap > 1000) { autoT0 = 0; return; }
    if (!autoT0) { autoT0 = now; autoN = 0; autoSlow = 0; return; }
    autoN++; if (gap > (touchScr ? SLOW_MS : PC_SLOW_MS)) autoSlow++;
    const span = now - autoT0;
    if (span < AUTO_WIN) return;
    const slow = autoSlow / Math.max(1, autoN);
    autoT0 = now; autoN = 0; autoSlow = 0;
    const steps = touchScr ? DPR_STEPS : PC_STEPS, native = window.devicePixelRatio || 1;
    const set = (k, why) => { dprStep = k; layout(); try { Report.crumb && Report.crumb('res ' + Math.min(native, steps[k]) + 'x (' + why + ', ' + Math.round(slow * 100) + '% slow)'); } catch (_) {} };
    if (slow > AUTO_SLOW && dprStep < steps.length - 1 && Math.min(native, steps[dprStep + 1]) < Math.min(native, steps[dprStep])) {
      if (now - autoUpAt < 30000) upWait = Math.min(300000, upWait * 2);
      autoGood = 0; set(dprStep + 1, 'down');
    } else if (slow < AUTO_OK && dprStep > resFloor()) {
      if ((autoGood += span) >= upWait) { autoGood = 0; autoUpAt = now; set(dprStep - 1, 'up'); }
    } else autoGood = 0;
  }
  window.addEventListener('orientationchange', () => setTimeout(layout, 250));

  // Zoom snaps so each game pixel covers a whole number of screen pixels; fractional
  // scaling makes some pixels wider than others and reads as blur on phones.
  // The steps come from the full resolution (ZDPR), not the one autoRes is drawing at: rounded to that, the zoom changed
  // (2 to 2.4, and back to 2.67) each time the resolution stepped, and the screen jumped on its own (owner, 2026-11-22).
  // Zoom limits. On a computer (owner, 2026-11-25) the widest view is two wheel notches out from the closest, so a big
  // screen never draws the whole map at once; phones keep the full range (pinch).
  const Z_MAX = 3.5, Z_MIN_TOUCH = 0.75, PC_WHEEL_OUT = 2;
  function snapIn(z, lo) {
    z = Math.max(lo, Math.min(Z_MAX, z));
    if (z * ZDPR < 1.5) return z;
    return Math.max(1, Math.round(z * ZDPR)) / ZDPR;
  }
  const wheelStep = (z) => Math.max(1 / ZDPR, z * 0.12);   // one wheel notch
  function zMin() {
    if (isTouch || (G && G.editing)) return Z_MIN_TOUCH;   // (the map editor keeps the full range on a computer too)
    let z = snapIn(Z_MAX, Z_MIN_TOUCH);
    for (let i = 0; i < PC_WHEEL_OUT; i++) z = snapIn(z - wheelStep(z), Z_MIN_TOUCH);
    return z;
  }
  function snapZ(z) { return snapIn(z, zMin()); }
  const EDGE_KEEP = 8;
  function clampCam() {
    cam.z = snapZ(cam.z);
    // cam.x, cam.y: the top left of the screen on the view plane (voxel.js toView). The middle of the screen is kept
    // over the map. While placing, it may go past the top edge by the placement bar's height, so a base by the top of
    // the map (Three Crossings' north-west start) is not stuck under the bar, which takes the taps.
    const vw = W / cam.z, vh = H / cam.z, top = placeMargin() / cam.z;
    let [x, y] = fromView(cam.x + vw / 2, cam.y + vh / 2);
    // Keep the middle of the screen a little inside the map (more when zoomed out), so less of the haze past the
    // edge shows; at most EDGE_KEEP cells, so a base by the edge can still be centred.
    const m = Math.min(EDGE_KEEP * CELL, 0.22 * Math.min(vw, vh / VIEW.F), WORLD / 2);
    x = Math.max(m, Math.min(WORLD - m, x)); y = Math.max(m - top, Math.min(WORLD - m, y));
    const [X, Y] = toView(x, y);
    cam.x = X - vw / 2; cam.y = Y - vh / 2;
  }
  function placeMargin() {
    if (!ui.placebar || ui.placebar.hidden) return 0;
    return Math.max(0, ui.placebar.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top + 8);
  }
  // The Flame Tower's fire, drawn as a flamethrower's stream. Looks only: its shots (world.js) still fly, land, splash
  // and burn as before, two every couple of seconds.
  // flameJet: while a tower is engaging (it has a target in range and has fired within a reload), one unbroken jet
  // runs from the projector's mouth out to the target, and stays on between shots and from one target to the next
  // (held JET_HOLD seconds when a target dies, while the tower picks another), so a group is hosed down in one go
  // instead of the stream starting over with every shot. It follows the head as it turns. jetOn / jetD / jetSeen are
  // draw-only state on the building (netcore.js SKIP).
  const JET_SPEED = 230, JET_HOLD = 0.45;
  function flameJet(v, b) {
    const w = b.def.weapon, t = b.target, head = HEADS.ftur;
    const engaged = b.buildT >= 1 && t && t.alive && typeof t.x === 'number' && G.t - (b.shotAt == null ? -99 : b.shotAt) < w.rof + 0.5
      && Math.hypot(t.x - b.x, t.y - b.y) < w.range + 12;
    if (engaged) { b.jetD = Math.hypot(t.x - b.x, t.y - b.y); b.jetSeen = G.t; if (b.jetOn == null) b.jetOn = G.t; }
    else if (b.jetOn != null && !(G.t - b.jetSeen < JET_HOLD)) b.jetOn = null;
    if (b.jetOn == null) return;
    const ca = Math.cos(b.tface), sa = Math.sin(b.tface);
    // From the nozzle (at the head's height) to the ground out along where the head points, in screen pixels.
    const [sx, sy] = onScreen(v, b.cx * CELL + head[1] + ca * 10, b.cy * CELL + head[2] + sa * 10, head[3] * VK + 3);
    const [ex, ey] = onScreen(v, b.x + ca * b.jetD, b.y + sa * b.jetD, 5);
    const full = Math.hypot(ex - sx, ey - sy), k = Math.min(1, ((G.t - b.jetOn) * JET_SPEED + 8) / full);
    screenDraw(v, () => streamLine(v, sx, sy, sx + (ex - sx) * k, sy + (ey - sy) * k));
  }
  // A shot from a tower whose jet is showing is part of that jet. Otherwise (the tower is gone, or an old save's shot)
  // it is drawn on its own: a short stream from where it left, or a ball of fire.
  function fireStream(v, p) {
    const f = p.from;
    if (f && f.alive && f.type === 'ftur' && f.jetOn != null) return;
    if (typeof p.sx === 'number') return streamLine(v, p.sx, p.sy, p.x, p.y);
    const r = 2.5 + Math.random();
    v.fillStyle = 'rgba(255,120,30,0.55)'; v.beginPath(); v.arc(p.x, p.y, r + 2, 0, 7); v.fill();
    v.fillStyle = '#ffb040'; v.beginPath(); v.arc(p.x, p.y, r, 0, 7); v.fill();
  }
  // A jet of fire from (sx, sy) to (ex, ey): thin and white-hot at the nozzle, wider and redder toward a rolling head.
  function streamLine(v, sx, sy, ex, ey) {
    const dx = ex - sx, dy = ey - sy, len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len, n = Math.max(2, Math.ceil(len / 2.5));
    for (const pass of [0, 1, 2]) {   // red-orange glow, then the orange body, then the white-hot core
      v.fillStyle = pass === 0 ? 'rgba(255,90,20,0.4)' : pass === 1 ? 'rgba(255,165,50,0.85)' : '#fff2b8';
      for (let i = 0; i <= n; i++) {
        const k = i / n, d = k * len, wob = (Math.random() - 0.5) * (0.6 + d * 0.03);
        const r = pass === 0 ? 2.2 + d * 0.035 + Math.random() : pass === 1 ? 1.3 + d * 0.022 + Math.random() * 0.6 : Math.max(0, 1.1 - k * 0.8);
        if (pass === 2 && k > 0.75) break;   // the core gives out before the head
        if (r <= 0.3) continue;
        v.beginPath(); v.arc(sx + ux * d - uy * wob, sy + uy * d + ux * wob, r, 0, 7); v.fill();
      }
    }
    const r = 3 + Math.random() * 1.5;   // the rolling head of the stream
    v.fillStyle = 'rgba(255,110,25,0.6)'; v.beginPath(); v.arc(ex, ey, r + 1.5, 0, 7); v.fill();
    v.fillStyle = '#ffb040'; v.beginPath(); v.arc(ex, ey, r, 0, 7); v.fill();
  }
  // World (x, y) at height h, in the pixels of canvas g as it is now set up; and drawing in those pixels.
  function onScreen(g, x, y, h) { const [wx, wy] = liftPt(x, y, h), m = g.getTransform(); return [m.a * wx + m.c * wy + m.e, m.b * wx + m.d * wy + m.f]; }
  function screenDraw(g, fn) { const up = g.upright; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.upright = false; try { fn(); } finally { g.upright = up; g.restore(); } }
  // The land beyond the map's edge (the iso view shows past it; looks only). WebGL draws the ground's own tiles mirrored
  // across each edge, RIM cells deep (gl.js edgeGhosts), so the landscape carries on: grass, sand, roads, the sea and
  // rivers. The woods that meet an edge carry on past it in loose clumps (rimTrees). Beyond that, and under it in the
  // 2D way, the edge's own colours (edgePic) fade into a haze from FADE0 to FADE1 cells out; the haze thickens over the
  // strip from VEIL0 to VEIL1 cells (edgeVeil); the screen past the picture is the haze too. Made once a battle.
  // (Until 2026-12-03 it was a band of woods 7 cells deep all round, on a darkened floor: owner, "it looks like a fence".)
  const EDGE_PAD = 24, RIM = 8, FADE0 = 3, FADE1 = RIM + 3, VEIL0 = 3.5, VEIL1 = RIM + 1.5;
  const hazeRGB = () => (snowy() ? [196, 204, 214] : [104, 116, 124]);
  let edgeFor = null, edgeCv = null, rimFor = null, rimList = null, veilCv = null;
  // The trees past the map's edge: the map's own trees within RIM cells of an edge, reflected across it (and across both
  // edges by a corner), each moved up to half a cell, thinner the farther out (so a wood frays into clumps), and given a
  // different picture of the same kind, so no copy of the wood inside shows. Only where a wood meets the edge; open
  // ground and water stay open. On the two sides nearest the camera (south-east and south-west of the turned view) they
  // stand back 1.5 cells, so they do not hide units at the edge. Sorted by y; drawn with drawTree like the map's own.
  function rimTrees() {
    if (rimFor === G && rimList) return rimList;
    const out = [], snow = snowy(), h = (a, b, c) => { let v = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); v = (v ^ (v >>> 13)) * 1274126177; return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
    const T = (G.ground && G.ground.trees) || [], W = WORLD, D = RIM * CELL;
    const mir = (v, m) => (m < 0 ? -v : m > 0 ? 2 * W - v : v);
    for (let i = 0; i < T.length; i++) {
      const tr = T[i], ex = tr.x < D ? -1 : tr.x > W - D ? 1 : 0, ey = tr.y < D ? -1 : tr.y > W - D ? 1 : 0;
      if (!ex && !ey) continue;
      for (const [mx, my, n] of [[ex, 0, 0], [0, ey, 1], [ex, ey, 2]]) {
        if ((!mx && !my) || (n === 2 && !(mx && my))) continue;
        const j = i * 3 + n, x = mir(tr.x, mx) + (h(j, 1, 7) - 0.5) * CELL, y = mir(tr.y, my) + (h(j, 2, 7) - 0.5) * CELL;
        const out2 = Math.hypot(Math.max(0, -x, x - W), Math.max(0, -y, y - W)) / D;
        if (out2 < 0.03 || out2 > 0.92) continue;
        if (h(j, 3, 7) > 0.78 - 0.5 * out2) continue;   // fewer farther out
        const near = Math.max(x - W, y - W);
        if (near > 0 && near < 1.5 * CELL) continue;
        const pine = !!tr.pine, set = snow ? scenery.snowPines : pine ? scenery.pines : scenery.trees;
        if (!set || !set.length) continue;
        const v = Math.floor(h(j, 4, 7) * set.length);
        out.push({ s: set[v], burnt: (pine ? scenery.burntPines : scenery.burntTrees)[v % 5], pine, x, y });
      }
    }
    out.sort((a, b) => a.y - b.y);
    rimFor = G; rimList = out; veilCv = null;
    return out;
  }
  // The rim's trees in the world box: their shadows drawn now, the trees returned to be sorted in with the units.
  function rimInView(g, x0, y0, x1, y1, keep, noShadow) {
    const T = rimTrees(), out = [];
    if (x0 > 0 && y0 > 0 && x1 < WORLD && y1 < WORLD) return out;
    let lo = 0, hi = T.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (T[m].y < y0) lo = m + 1; else hi = m; }
    g.globalAlpha = 0.45;
    for (let i = lo; i < T.length && T[i].y < y1; i++) {
      const tr = T[i];
      if (tr.x < x0 || tr.x > x1 || (keep && !keep(tr.x, tr.y))) continue;
      if (!noShadow) g.drawImage(tr.s.sh, Math.round(tr.x + tr.s.sox), Math.round(tr.y + tr.s.soy));
      out.push({ kind: 'tree', x: tr.x, y: tr.y, tr, p: 0, i: 90000 + i });
    }
    g.globalAlpha = 1;
    return out;
  }
  // Haze over the land past the edge (drawn after its trees): clear to VEIL0 cells out, thick by VEIL1.
  function edgeVeil() {
    if (veilCv && rimFor === G) return veilCv;
    const P = EDGE_PAD, N = MAP + 2 * P, c = mkCanvas(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, [hr, hg, hb] = hazeRGB();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const out = Math.hypot(Math.max(P - x, 0, x - (P + MAP - 1)), Math.max(P - y, 0, y - (P + MAP - 1)));
      const t = Math.max(0, Math.min(1, (out - VEIL0) / (VEIL1 - VEIL0))), i = (y * N + x) * 4;
      d[i] = hr; d[i + 1] = hg; d[i + 2] = hb; d[i + 3] = 255 * t * t * (3 - 2 * t);
    }
    g.putImageData(img, 0, 0);
    veilCv = c;
    return c;
  }
  function edgePic() {
    if (edgeFor === G && edgeCv) return edgeCv;
    const P = EDGE_PAD, N = MAP + 2 * P, c = mkCanvas(N, N), g = c.getContext('2d');
    g.drawImage(miniTerrain, P, P);
    g.drawImage(miniTerrain, 0, 0, MAP, 1, P, 0, MAP, P); g.drawImage(miniTerrain, 0, MAP - 1, MAP, 1, P, P + MAP, MAP, P);
    g.drawImage(miniTerrain, 0, 0, 1, MAP, 0, P, P, MAP); g.drawImage(miniTerrain, MAP - 1, 0, 1, MAP, P + MAP, P, P, MAP);
    for (const [sx, sy, dx, dy] of [[0, 0, 0, 0], [MAP - 1, 0, P + MAP, 0], [0, MAP - 1, 0, P + MAP], [MAP - 1, MAP - 1, P + MAP, P + MAP]]) g.drawImage(miniTerrain, sx, sy, 1, 1, dx, dy, P, P);
    const soft = mkCanvas(N, N), s = soft.getContext('2d');
    s.filter = 'blur(1.5px)'; s.drawImage(c, 0, 0); s.filter = 'none';
    const img = s.getImageData(0, 0, N, N), d = img.data, [hr, hg, hb] = hazeRGB();
    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const noise = (x, y) => {   // smooth value noise, 6 cells across
      const X = x / 6, Y = y / 6, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = hash(x0, y0), b = hash(x0 + 1, y0), c2 = hash(x0, y0 + 1), e = hash(x0 + 1, y0 + 1);
      return (a + (b - a) * sx) * (1 - sy) + (c2 + (e - c2) * sx) * sy;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const ox = Math.max(P - x, 0, x - (P + MAP - 1)), oy = Math.max(P - y, 0, y - (P + MAP - 1)), out = Math.hypot(ox, oy);
      if (!out) continue;
      const i = (y * N + x) * 4;
      const t = Math.max(0, Math.min(1, (out - FADE0) / (FADE1 - FADE0))), k = t * t * (3 - 2 * t);
      const n = 0.92 + 0.16 * noise(x, y) * Math.min(1, out / 3);   // patches of thicker and thinner haze
      d[i] = d[i] * (1 - k) + hr * n * k; d[i + 1] = d[i + 1] * (1 - k) + hg * n * k; d[i + 2] = d[i + 2] * (1 - k) + hb * n * k; d[i + 3] = 255;
    }
    s.putImageData(img, 0, 0);
    edgeFor = G; edgeCv = soft;
    return soft;
  }
  // Slow wisps of mist drifting over the haze past the map's edge (looks only).
  function edgeMist(v, ox, oy, bw, bh, onScr) {
    const [hr, hg, hb] = hazeRGB(), t = performance.now() / 1000, R = 9 * CELL, step = 7 * CELL;
    v.save();
    // (only out where the haze is thick, RIM cells and more past the edge: over the land just past it its cut edge showed as
    // a pale band running along the edge)
    const K = RIM * CELL;
    v.beginPath(); v.rect(ox - R, oy - R, bw + 2 * R, bh + 2 * R); v.rect(-K, -K, WORLD + 2 * K, WORLD + 2 * K); v.clip('evenodd');
    for (let gy = Math.floor((oy - R) / step); gy <= Math.ceil((oy + bh + R) / step); gy++) for (let gx = Math.floor((ox - R) / step); gx <= Math.ceil((ox + bw + R) / step); gx++) {
      const ph = ((gx * 92821 + gy * 68917) % 1000) / 1000;
      const x = (gx + 0.5) * step + Math.sin(t * 0.07 + ph * 6.3) * 2 * CELL + ((t * 6 + ph * step) % step) - step / 2;
      const y = (gy + 0.5) * step + Math.cos(t * 0.05 + ph * 4.1) * 1.5 * CELL;
      const out = Math.max(-x, x - WORLD, -y, y - WORLD);
      if (out < -2 * CELL || !onScr(x, y, R, R, R)) continue;
      const a = 0.22 * Math.min(1, (out + 2 * CELL) / (4 * CELL)) * (0.5 + 0.5 * Math.sin(t * 0.3 + ph * 9));
      const gr = v.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, `rgba(${hr + 30},${hg + 30},${hb + 30},${a})`); gr.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
      v.fillStyle = gr; v.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    v.restore();
  }
  // A soft band of haze just inside the edge (on the ground, under the units), so the ground does not stop on a hard line.
  function edgeSeam(v, ox, oy, bw, bh) {
    const [hr, hg, hb] = hazeRGB(), B = 2.5 * CELL, hz = (a) => `rgba(${hr},${hg},${hb},${a})`;
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 0, B, 0, 0, WORLD, B], [0, WORLD, 0, WORLD - B, 0, WORLD - B, WORLD, B], [0, 0, B, 0, 0, 0, B, WORLD], [WORLD, 0, WORLD - B, 0, WORLD - B, 0, B, WORLD]]) {
      if (rx + rw < ox || rx > ox + bw || ry + rh < oy || ry > oy + bh) continue;
      const gr = v.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, hz(0.3)); gr.addColorStop(0.5, hz(0.08)); gr.addColorStop(1, hz(0));
      v.fillStyle = gr; v.fillRect(rx, ry, rw, rh);
    }
  }
  function centerOn(x, y) { [x, y] = toView(x, y); cam.x = x - W / cam.z / 2; cam.y = y - H / cam.z / 2; clampCam(); }
  // Screen point to the world point on the ground under it.
  const s2w = (sx, sy) => {
    // The point of the (raised: look.js gLift) ground that shows at screen (sx, sy): the flat point, then a few steps
    // down the screen by the lift there (the hills are gentle, so this settles at once).
    const X = cam.x + sx / cam.z, Y = cam.y + sy / cam.z;
    let [x, y] = fromView(X, Y);
    if (!(LOOK.hills && G && G.hgt)) return { x, y };
    // The nearest ground in this screen column that shows at Y: from as far in front as the highest hill could show
    // there, back until a point of the ground stands at or above Y (a hill in front hides what is behind it).
    const M = hillMax();
    for (let d = M + 2; d >= 0; d -= 2) {
      const [px, py] = fromView(X, Y + d);
      if (d - gLift(px, py) <= 0) {   // the ground here shows at or above Y: the answer lies between this step and the last
        let lo = d, hi = d + 2;
        for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2, [qx, qy] = fromView(X, Y + m); if (m - gLift(qx, qy) <= 0) lo = m; else hi = m; }
        [x, y] = fromView(X, Y + lo);
        return { x, y };
      }
    }
    return { x, y };
  };

  // ---------------------------------------------------------------------------
  // Game start
  // ---------------------------------------------------------------------------
  let online = null;   // { opponent } during an online battle
  let mission = false; // a skirmish the player started or continued (not the battle behind the menu): saved as it goes
  let mapId = DEFAULT_MAP;   // the skirmish map chosen on the map screen
  let skirmishSides = null;  // and its sides, from the skirmish lobby (newWorld's sides: yours first, each computer with its difficulty)
  // A team skirmish: you (side 0) and computer allies of your side against as many of the other, the
  // alliances alternating (sides 0, 2, 4 are yours).
  // sides: the skirmish lobby's (null: a 1 v 1 against the computer). ?side=1 in the address: you play side 1 of a 1 v 1.
  function startGame(seed, sides = null, watch = false) {
    if (sides && watch) sides = sides.map((d) => Object.assign({}, d, { ai: true, diff: d.diff || 'normal' }));
    if (sides && !watch && mySide === 1 && sides.length === 2) newWorld(faction, diffKey, seed, 1, false, mapId, [sides[1], Object.assign({}, sides[0], { ally: 1 })].map((d, i) => Object.assign(d, { ally: i })));
    else if (sides) newWorld(faction, diffKey, seed, 0, false, mapId, sides);
    else newWorld(faction, diffKey, seed, mySide, false, mapId);
    online = null; mission = false;
    if (watch) { G.spectate = true; G.mapViewUsed = true; G.speed = 1; G.seen = new Uint8Array(NCELLS).fill(1); }
    afterNewWorld(faction);
  }
  // resumed: a saved game, which keeps its auto attack and camera.
  function afterNewWorld(faction, resumed) {
    radarWas = null;
    if (DIAG.on) setTimeout(() => DIAG.battle(resumed ? 'resumed' : mission ? 'mission' : G.spectate ? 'watch' : 'menu'), 0);
    mapPictures();
    for (let i = 0; i < NCELLS; i++) {
      mtctx.fillStyle = terrainMini()[G.terr[i]];
      mtctx.fillRect(cellX(i), cellY(i), 1, 1);
    }
    ui.sidebar.dataset.faction = faction;
    cameoSig = { L: '', R: '' }; selSig = ''; lastCredits = null;
    // Auto attack starts off (new units spread out and guard the base): it can only be switched on
    // once an enemy building has been uncovered.
    if (!resumed && !G.spectate) G.teams[G.me].auto = false;
    document.body.classList.toggle('spectate', !!G.spectate);
    ui.autoBtn.setAttribute('aria-pressed', String(!!G.teams[G.me].auto));
    setAimMove(false);
    ui.allyBtn.hidden = ui.returnBtn.hidden = ui.giveBtn.hidden = !teamGame();
    if (giveEl) giveEl.hidden = true;
    layout();
    if (resumed) return;
    const cy = G.entities.find((e) => e.team === G.me && e.type === 'cy') || { x: (G.teams[G.me].start.cx + 0.5) * CELL, y: (G.teams[G.me].start.cy + 0.5) * CELL };   // (the map explorer: no base, its start)
    cam.z = Math.max(1, Math.min(2.5, Math.round((W / (CELL * 18)) * 4) / 4));
    centerOn(cy.x + 40, cy.y - 30);
  }

  // Saved co-op battles: this phone's match row for each (save id -> match id), so a continued battle is the same match.
  const coopMatches = () => { try { return JSON.parse(localStorage.getItem('rh-coop-matches')) || {}; } catch (_) { return {}; } };
  // A co-op battle saved and closed (by anyone in it): no result; back to the menu, on the online page that says how to continue.
  UIBridge.lookAt = (x, y) => { if (G) centerOn(x, y); };   // chat.js: a ping's line in the chat log
  UIBridge.eva = (msg) => evaCalm(msg, 3);
  // Was a note in the announcer's text line (gl.js: the HD frame stepped down); that line is gone (owner, 2026-12-02).
  UIBridge.tip = () => {};
  UIBridge.saved = (by) => {
    Report.park();
    endPlace();
    startGame();
    showMenu('start');
    Online.open(faction, `${by} saved the battle. To continue it, host a game, have the same friends join, and pick it under Saved co-op battles.`);
  };
  // An online battle (net.js): o = { seed, faction, me, opponent }.
  UIBridge.start = (o) => {
    Report.quit();
    Debrief.close();
    endPlace();
    Net.hookHost();
    newWorld(o.faction, o.diff || 'normal', o.seed, o.me, true, o.map, o.sides);
    // A spectator (net.js begin, spec): the whole map, no controls, nothing reported.
    if (o.spec) { G.spectate = true; G.mapViewUsed = true; G.seen = new Uint8Array(NCELLS).fill(1); for (const f of G.fog) f.fill(1); }
    // A co-op with a computer teammate (sides[i].mate) is unranked: the board is for players only.
    const mates = (o.sides || []).some((x) => x.mate);
    const coop = !battleOf(o.mode).coop ? null : o.mode === 'coop' && !mates ? 'board' : 'unranked';
    online = { opponent: o.opponent, coop, diff: o.diff || 'normal', spec: !!o.spec };
    Sound.newMatch();
    afterNewWorld(o.faction);
    // Co-op against the computer is 'pve', with its difficulty; the rest 'pvp'.
    // In co-op the match row's opponent column holds the teammate's name, for the co-op leaderboard.
    // (3 v AI is reported as 'pve' too, with stats.size 3, but has no leaderboard of its own yet: see Report.stats)
    if (o.spec) { /* (a spectator's battle is not theirs: no match report) */ }
    else if (coop) {
      // A saved co-op battle continued: this phone carries on its own match row from before, if it played it.
      const ids = coopMatches(), mine = o.resume !== undefined && o.save ? ids[o.save] : null;
      if (mine) Report.resume(mine, o.faction, o.diff || 'normal', 'pve', o.partner || 'Commander');
      else Report.start(o.faction, o.diff || 'normal', 'pve', o.partner || 'Commander');
      if (o.save && Report.matchId) {
        ids[o.save] = Report.matchId;
        const keep = Object.keys(ids).slice(-10);
        try { localStorage.setItem('rh-coop-matches', JSON.stringify(Object.fromEntries(keep.map((k) => [k, ids[k]])))); } catch (_) {}
      }
    } else Report.start(o.faction, null, 'pvp', o.opponent);
    hideMenu();   // (the online page stays up over it, with everyone's loading bars, until the battle runs: UIBridge.ran)
  };
  // A replay (replay.js): the battle made from its header, as an online guest's copy is, seen whole; and leaving it.
  // keepCam: the camera stays where it is (a seek backward re-creates the battle; the build-order panel's jumps keep the view).
  UIBridge.replayStart = (h, keepCam) => {
    const c0 = keepCam ? { x: cam.x, y: cam.y, z: cam.z } : null;
    Net.leave();
    if (mission) { Report.quit(); mission = false; }
    Debrief.close();
    endPlace();
    const sides = (h.sides || []).map((x) => ({ faction: x.faction === 'soviets' ? 'soviets' : 'allies', ally: x.ally ? 1 : 0, ai: false, name: x.name || (x.ai ? 'Computer' : null) }));
    newWorld(sides[0] ? sides[0].faction : 'allies', 'normal', h.seed, 0, true, h.map, sides.length >= 2 ? sides : null);
    online = null;
    G.remote = true; Net.clearCopy();
    G.spectate = true; G.mapViewUsed = true; G.weather = null; G.clearSky = true;
    G.seen = new Uint8Array(NCELLS).fill(1); for (const f of G.fog) f.fill(1);
    Sound.newMatch();
    afterNewWorld(G.teams[0].faction);
    if (c0) { Object.assign(cam, c0); clampCam(); }
    else { const st = G.teams[0].start; cam.z = 1; centerOn((st.cx + 0.5) * CELL, (st.cy + 0.5) * CELL); clampCam(); }   // (the first side's base)
    hideMenu();
  };
  UIBridge.replayLeave = () => { endPlace(); startGame(); showMenu('start'); };
  UIBridge.ran = () => {};
  $('onlineBtn').addEventListener('click', () => Online.open(faction));

  // A mission the player starts (not the battle behind the menu): reported anonymously, see report.js.
  function startMission() {
    Net.leave();
    Report.quit();   // a mission left undecided counts as quit
    SaveGame.clear();
    startGame(undefined, skirmishSides);
    Sound.newMatch();
    mission = true;
    Replay.start('skirmish');   // every battle is recorded; the debrief offers to keep it
    Report.start(faction, diffKey);
  }
  // Watch AI vs AI (the owner's tool for tuning maps, 2026-11-21): every side a computer, the whole map shown, the
  // controls hidden, nothing reported or saved (the saved skirmish is kept). Speed in the Options menu.
  // Explore a map (owner, 2026-11-24: "an option in the game to load into an empty map with no fog of war"): the map
  // screen's Explore button. No bases, units or computer players, the whole map uncovered, no weather; nothing saved or
  // reported. Look round with the usual camera; the menu's Quit leaves it.
  function startExplore() {
    Net.leave();
    if (mission) Report.quit();
    newWorld(faction, diffKey, undefined, 0, false, mapId, null, true);
    online = null; mission = false;
    G.spectate = true; G.mapViewUsed = true; G.speed = 1; G.weather = null;
    G.seen = new Uint8Array(NCELLS).fill(1); for (const f of G.fog) f.fill(1);
    afterNewWorld(faction);
    Sound.newMatch();
  }
  function startWatch() {
    Net.leave();
    if (mission) Report.quit();
    startGame(undefined, skirmishSides, true);
    Sound.newMatch();
  }
  // The skirmish under way is saved when the menu opens (which it also does when the phone locks or
  // switches apps) and every two minutes; Continue on the menu picks it up again. Saved games (the menu) also writes it to
  // one of three slots, and lists every save, this device's and (signed in) the account's: save.js.
  const saveView = () => ({ faction, diffKey, cam: { x: cam.x, y: cam.y, z: cam.z, view: VIEW.rot }, match: Report.matchId });
  function autosave() {
    if (mission && G && !G.over && !Net.role) return SaveGame.save(saveView()).then(showContinue);
  }
  setInterval(() => { if (G && !G.paused) autosave(); }, 120 * 1000);
  const sideName = (f) => (f === 'allies' ? 'Allies' : 'Soviets');
  const saveLine = (m) => `${sideName(m.faction)} vs ${sideName(m.foe)} · ${DIFFICULTY[m.diffKey] ? DIFFICULTY[m.diffKey].label : ''} · ${fmt(m.t)}`;
  let autoEntry = null;   // the autosave Continue picks up: { slot, meta, where }
  function showContinue() {
    const b = $('continueBtn');
    const show = (e) => {
      autoEntry = e && e.meta ? e : null;
      b.hidden = !autoEntry || !ui.menu.dataset.mode || ui.menu.dataset.mode !== 'start';
      if (autoEntry) b.innerHTML = `Continue<small>${saveLine(autoEntry.meta)}${autoEntry.where === 'account' ? ' · from your account' : ''}</small>`;
    };
    SaveGame.info().then((m) => { if (!autoEntry || !m) show(m ? { slot: 'auto', meta: m, where: 'device' } : null); })
      .then(() => SaveGame.list()).then((l) => show(l.find((e) => e.slot === 'auto')));
  }
  async function continueMission(slot = 'auto', from = 'device') {
    Net.leave();
    Report.quit();
    endPlace();
    const r = await SaveGame.load(slot, from);
    if (!r) { if (slot === 'auto') $('continueBtn').hidden = true; eva('No saved game'); return false; }
    faction = FACTIONS[r.faction] ? r.faction : faction; diffKey = DIFFICULTY[r.diffKey] ? r.diffKey : diffKey;
    online = null; mission = true;
    afterNewWorld(faction, true);
    if (r.cam && r.cam.view === VIEW.rot) { cam.x = r.cam.x; cam.y = r.cam.y; cam.z = r.cam.z; clampCam(); }
    else if (r.cam) { cam.z = r.cam.z; centerOn(r.cam.x + W / r.cam.z / 2, r.cam.y + H / r.cam.z / 2); }   // (saved before the iso view: world coordinates)
    // The same match as before it was saved: only the autosave, continued on the device that played it (match_end only
    // takes the device that started the match, and a slot may hold a battle already finished). Otherwise a new match.
    const own = slot === 'auto' && (!r.meta.device || r.meta.device === Report.device);
    Report.resume(own ? r.match : null, faction, diffKey);
    Replay.start('skirmish');   // (the rest of the battle, from where it was saved)
    hideMenu();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function drawHealth(g, e, x, y, w) {
    const f = Math.max(0, e.hp / e.maxHp);
    x = Math.round(x - w / 2); y = Math.round(y);
    g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, w + 2, 4);
    g.fillStyle = f > 0.5 ? '#3ed04a' : f > 0.25 ? '#e8d23a' : '#e03a2a';
    g.fillRect(x, y, Math.max(1, Math.round(w * f)), 2);
  }
  // Veterancy: one gold chevron per rank at the unit's lower right; an elite unit wears a star.
  function drawRank(g, e) {
    const r = e.cls === 'inf' ? Math.round(e.def.r * INF_SCALE * UNITVIS.infK()) : e.def.r, [ux, uy] = unitSpot(e), x = Math.round(ux + r - 1), y0 = Math.round(uy + (e.cls === 'inf' ? -2 : r - 2));
    if (e.rank >= VET.at.length) {
      g.fillStyle = '#000'; g.fillRect(x - 3, y0 - 3, 7, 7);
      g.fillStyle = '#ffd65a'; g.fillRect(x - 2, y0, 5, 1); g.fillRect(x, y0 - 2, 1, 5); g.fillRect(x - 1, y0 - 1, 3, 3);
      g.fillStyle = '#fff6c8'; g.fillRect(x, y0, 1, 1);
      return;
    }
    for (let i = 0; i < e.rank; i++) {
      const y = y0 - i * 3;
      g.fillStyle = '#000'; g.fillRect(x - 3, y - 1, 7, 4);
      g.fillStyle = '#ffd65a'; g.fillRect(x, y - 1, 1, 1); g.fillRect(x - 1, y, 3, 1); g.fillRect(x - 2, y + 1, 2, 1); g.fillRect(x + 1, y + 1, 2, 1);
    }
  }
  function brackets(g, x0, y0, x1, y1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    g.fillStyle = '#f2f2ea';
    const L = 3;
    g.fillRect(x0, y0, L, 1); g.fillRect(x0, y0, 1, L);
    g.fillRect(x1 - L + 1, y0, L, 1); g.fillRect(x1, y0, 1, L);
    g.fillRect(x0, y1, L, 1); g.fillRect(x0, y1 - L + 1, 1, L);
    g.fillRect(x1 - L + 1, y1, L, 1); g.fillRect(x1, y1 - L + 1, 1, L);
  }
  const seenAt = (x, y) => G.seen[cellOfPos(x, y)];
  // Whether every cell of a world box (and one round it) has been seen: no shroud to draw there.
  let shroudDark = 1;   // (unexplored cells, counted when the fog is redrawn below)
  const shroudClear = (x0, y0, x1, y1) => {
    const c0 = Math.max(0, Math.floor(x0 / CELL) - 1), c1 = Math.min(MAP - 1, Math.floor(x1 / CELL) + 1), r0 = Math.max(0, Math.floor(y0 / CELL) - 1), r1 = Math.min(MAP - 1, Math.floor(y1 / CELL) + 1);
    for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) if (!G.seen[y * MAP + x]) return false;
    return true;
  };
  const houseSeen = (h) => G.seen[idx(h.cx, h.cy)] || G.seen[idx(h.cx + h.w - 1, h.cy + h.h - 1)];
  const visibleToPlayer = (e) => !e.inHouse && (alliedSides(e.team, G.me) || (!camoHidden(e, G.me) && (e.kind === 'bld' ? (G.seen[idx(e.cx, e.cy)] || G.seen[idx(e.cx + e.w - 1, e.cy + e.h - 1)]) : seenAt(e.x, e.y))));

const gateAnim = new Map();   // cell -> { v: how far a gate's barrier is down (0 to 1), t: when last drawn }
// Phones keep at most SPRITE_KEEP sprites made in play (owner, 2026-11-21, after a 3 v 3 crashed a phone: "1", lighter
// memory on phones). Soldiers' frames at every facing in six colours came to some 3,700 pictures by 18 minutes, all kept.
// Only pictures made here (canvases) are let go, least lately drawn first and none drawn in the last SPRITE_IDLE ms;
// baked ones (ImageBitmaps from sprites/) stay. One let go is simply made again when next drawn (within SPRITE_BUDGET).
const SPRITE_KEEP = typeof GROUND_ROOMY !== 'undefined' && GROUND_ROOMY ? Infinity : 1500, SPRITE_IDLE = 10000;
const spriteUsed = new Map();   // spriteCache2 key -> when it was last drawn (the frame's time)
let spriteFrame = 0, spriteNow = 0;
if (SPRITE_KEEP < Infinity && typeof sprite === 'function') {
  const orig = sprite;
  sprite = function (mkey, build, angle, fkey, opts) {
    const s = orig(mkey, build, angle, fkey, opts);
    if (s && s.img && !isBakedPic(s.img)) spriteUsed.set((FLAT_PASS ? mkey + '~flat' : mkey) + '|' + fkey, spriteNow);
    return s;
  };
}
// The drawing list in depth order (e._key), exactly as a stable sort gives it (ties keep the list's order), in about
// linear time: each thing dropped into one of n buckets by its key (in the list's order, so ties stay in order), then one
// insertion pass, which only has to sort within a bucket. ground.sort() with a comparator was ~1.5 ms a frame headless
// with 2,000 things (trees, crags, units) zoomed out over a 3 v 3.
let dsCount = new Int32Array(0), dsOut = [];
function depthSort(a) {
  const n = a.length;
  if (n < 64) { a.sort((p, q) => p._key - q._key); return a; }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const k = a[i]._key; if (!(k >= lo)) lo = k; if (!(k <= hi)) hi = k; }
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi === lo) { a.sort((p, q) => p._key - q._key); return a; }   // (NaN or all level)
  const nb = n, sc = (nb - 1) / (hi - lo);
  if (dsCount.length < nb + 1) dsCount = new Int32Array(nb * 2 + 1);
  const cnt = dsCount; cnt.fill(0, 0, nb + 1);
  for (let i = 0; i < n; i++) cnt[((a[i]._key - lo) * sc | 0) + 1]++;
  for (let b = 1; b <= nb; b++) cnt[b] += cnt[b - 1];
  const out = dsOut; out.length = n;
  for (let i = 0; i < n; i++) { const e = a[i]; out[cnt[(e._key - lo) * sc | 0]++] = e; }
  for (let i = 1; i < n; i++) {   // (strictly greater moves: equal keys keep their order)
    const e = out[i], k = e._key; let j = i - 1;
    while (j >= 0 && out[j]._key > k) { out[j + 1] = out[j]; j--; }
    out[j + 1] = e;
  }
  for (let i = 0; i < n; i++) a[i] = out[i];
  out.length = 0;
  return a;
}
function trimSprites() {
  if (spriteUsed.size <= SPRITE_KEEP) return;
  const old = [...spriteUsed].filter((e) => spriteNow - e[1] > SPRITE_IDLE).sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < old.length && spriteUsed.size > SPRITE_KEEP * 0.8; i++) { spriteCache2.delete(old[i][0]); spriteUsed.delete(old[i][0]); }
}
function draw() {
    spriteSpend = 0;   // (models.js: sprites made this frame)
    spriteNow = performance.now();
    if (++spriteFrame % 120 === 0) trimSprites();
    // Where the drawing time goes, part by part (art.js drawParts, for the match report): lap(k) adds the time since
    // the last lap to part k.
    const DP = drawParts; for (const k in DP) DP[k] = 0;
    let lapT = performance.now();
    const lap = (k) => { const t = performance.now(); DP[k] += t - lapT; lapT = t; };
    const z = cam.z;
    // The view canvas holds the screen at zoom 1 (VW x VH); its top left is (vx, vy) on the view plane (voxel.js
    // toView). The world is drawn through a transform that turns and squashes it (iso view); (ox, oy, bw, bh) is the
    // world box round what is on screen, with room below for tall things standing just off the bottom edge.
    const VW = Math.ceil(W / z) + 2, VH = Math.ceil(H / z) + 2, vx = Math.floor(cam.x), vy = Math.floor(cam.y);
    const corners = [fromView(vx - 40, vy - 40), fromView(vx + VW + 40, vy - 40), fromView(vx - 40, vy + VH + 140), fromView(vx + VW + 40, vy + VH + 140)];
    const ox = Math.floor(Math.min(...corners.map((c) => c[0]))), oy = Math.floor(Math.min(...corners.map((c) => c[1])));
    const bw = Math.ceil(Math.max(...corners.map((c) => c[0]))) - ox, bh = Math.ceil(Math.max(...corners.map((c) => c[1]))) - oy;
    if (view.width < VW || view.height < VH) { view.width = VW + 64; view.height = VH + 64; }
    let v = uprightCtx(vctx);   // (let: gl.js's recorder stands in for it from the ground to the end of the list)
    const realV = v;
    let glRec = false;
    v.upright = false;
    v.setTransform(1, 0, 0, 1, 0, 0);
    v.imageSmoothingEnabled = false;
    const glWill = !!G && GLR.ready && GLR.ready();   // (gl.js will draw this frame: the view is then not filled nor given the edge here)
    if (!glWill) { v.fillStyle = G ? `rgb(${hazeRGB()})` : '#000'; v.fillRect(0, 0, VW, VH); }
    // With WebGL the view canvas is never shown, but a few things are still drawn on it: cleared whole every frame, else
    // Chrome keeps every drawing command on it, waiting to draw them (2026.11.20.5: ~100 KB a frame at 1280x720, ~40 s
    // to a crash at a tester's 2560x1370 x1.5 and 115 frames a second, in the Windows app).
    else v.clearRect(0, 0, v.canvas.width, v.canvas.height);
    if (!G) return;
    // A bridge span destroyed or rebuilt: the minimap's terrain follows.
    const sig = (G.spans || []).map((s) => (s.alive ? 1 : 0)).join('');
    if (sig !== spanSig) {
      spanSig = sig;
      for (const s of G.spans || []) for (const c of s.cells) { mtctx.fillStyle = terrainMini()[G.terr[c]]; mtctx.fillRect(cellX(c), cellY(c), 1, 1); }
      radarWas = null;
    }
    // The world box round a turned screen is about twice the screen's area, so things are also culled by where they
    // show on the screen (margins in view pixels: sideways, above, and below for tall things standing just off the
    // bottom edge). Before, half of the trees, ore, units and effects drawn on a big screen zoomed out were off it.
    const onScr = (x, y, m = 120, up = 100, down = 220) => {
      const X = x * VIEW.c - y * VIEW.s - vx, Y = (x * VIEW.s + y * VIEW.c) * VIEW.F - vy;
      return X > -m && X < VW + m && Y > -up && Y < VH + down;
    };
    // Whether the screen shows anything past the map's edge (the box round it often does when the screen does not).
    const past = corners.some(([x, y]) => x < 0 || y < 0 || x > WORLD || y > WORLD);
    const sx = Math.max(0, ox), sy = Math.max(0, oy);
    const sw = Math.min(WORLD, ox + bw) - sx, sh = Math.min(WORLD, oy + bh) - sy;
    // The ground is painted in tiles as it comes into view (art.js makeGround): up to 6 ms a frame for what is on
    // screen, then 3 ms for the tiles round it.
    // Only the ground tiles that show: the world box round a turned screen is about three times the screen.
    if (G.ground.keep) G.ground.keep((x0, y0, T, pad) => {
      const m = 8 + (pad || 0) * 0.7, shows = (fx, fy) => {
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
        for (const [x, y] of [[x0, y0], [x0 + T, y0], [x0, y0 + T], [x0 + T, y0 + T]]) { const [X, Y] = toView(fx(x), fy(y)); a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y); }
        return c > vx - m && a < vx + VW + m && d > vy - m && b < vy + VH + m;
      };
      const same = (v) => v;
      if (shows(same, same)) return true;
      // (a tile by the edge is also kept while its mirror past the edge shows: gl.js edgeGhosts)
      if (!past) return false;
      const D = RIM * CELL, lo = (v) => -v, hi = (v) => 2 * WORLD - v;
      const fx = x0 < D ? lo : x0 + T > WORLD - D ? hi : null, fy = y0 < D ? lo : y0 + T > WORLD - D ? hi : null;
      return !!((fx && shows(fx, same)) || (fy && shows(same, fy)) || (fx && fy && shows(fx, fy)));
    });
    // gl.js stage 6: the whole ground on the GPU (art.js's tiles not wanted once it is ready, nor while it is made behind
    // the Loading card).
    const resident = typeof GLR === 'object' && GLR && GLR.resident ? GLR.resident() : null;
    if (resident !== 'ready' && !(resident === 'building' && loadFor && loadFor.g === G && !loadFor.done)) G.ground.update(sx, sy, sw, sh, 6, 3);
    const toWorld = () => v.setTransform(VIEW.c, VIEW.s * VIEW.F, -VIEW.s, VIEW.c * VIEW.F, -vx, -vy);   // world -> view canvas
    // gl.js (stage 5): a soft, wide drawing (the haze and the mist past the map's edge) drawn at a quarter of the view's size
    // and stretched up smoothly: one picture for WebGL, not megapixels of gradients cut out of its 2D layer every frame.
    const soft = (name, fn) => {
      const Q = 4, w = Math.ceil(VW / Q), h = Math.ceil(VH / Q);
      const c = softCv[name] || (softCv[name] = mkCanvas(w, h));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      g.setTransform(VIEW.c / Q, VIEW.s * VIEW.F / Q, -VIEW.s / Q, VIEW.c * VIEW.F / Q, -vx / Q, -vy / Q);
      fn(g);
      c._ver = (c._ver || 0) + 1; c._own = true;
      const m = v.getTransform(), up = v.upright, sm = v.imageSmoothingEnabled;
      v.upright = false; v.setTransform(1, 0, 0, 1, 0, 0); v.imageSmoothingEnabled = true; v.drawImage(c, 0, 0, w * Q, h * Q);
      v.setTransform(m); v.upright = up; v.imageSmoothingEnabled = sm;
    };
    toWorld();
    if (past && !glWill) {   // past the map's edge: its land carried on, fading into haze
      v.imageSmoothingEnabled = true;
      const e = edgePic(), P = EDGE_PAD;
      v.drawImage(e, -P * CELL, -P * CELL, (MAP + 2 * P) * CELL, (MAP + 2 * P) * CELL);
      v.imageSmoothingEnabled = false;
    }
    const c0 = Math.max(0, Math.floor(ox / CELL)), c1 = Math.min(MAP - 1, Math.floor((ox + bw) / CELL));
    const r0 = Math.max(0, Math.floor(oy / CELL)), r1 = Math.min(MAP - 1, Math.floor((oy + bh) / CELL));
    // The raised ground (look.js hillWarp): the ground in chunks, back to front, each with its patches (hillPatch), the
    // ore whose cells lie behind its back corner (each on the ground under it) and its layer of wrecks and bodies. The
    // chunks that hide ground behind them (occ) are kept to be drawn again over the units and trees behind them.
    const warp = hillWarp(v, vx, vy);
    let ores = null, occs = null, drawCh = null;
    const glGround = GLR.ground(v, vx, vy, VW, VH, sx, sy, sw, sh);   // gl.js: the ground drawn by WebGL (stage 1), or false
    if (glGround) {
      // gl.js: from here to the end of the list, what is drawn into the view is recorded into WebGL (over its ground, in
      // order), and the frame is put into the view once at the end (GLR.listEnd). Ore first, each tested against the
      // ground's depth (a hill hides ore behind it); then marks on the ground (no depth), then the list.
      v = GLR.listBegin(realV) || realV; glRec = v !== realV;
      if (glRec && past) {   // (stage 4: past the map's edge into the scene too, behind the ground (depth 1: only where it is not), so it is lit)
        GLR.listDepth(GLR.depthFar); v.imageSmoothingEnabled = true;
        const e = edgePic(), P = EDGE_PAD;
        v.drawImage(e, -P * CELL, -P * CELL, (MAP + 2 * P) * CELL, (MAP + 2 * P) * CELL);
        v.imageSmoothingEnabled = false; GLR.listDepth(null);
      }
      const list = [];
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        const c = idx(cx, cy), o = G.ore[c];
        if (o && onScr((cx + 0.5) * CELL, (cy + 0.5) * CELL, 40, 40, 40)) list.push({ cx, cy, o, gem: G.gem[c], key: viewDepth((cx + 0.5) * CELL, (cy + 0.5) * CELL) });
      }
      list.sort((a, b) => a.key - b.key);
      for (const r of list) { if (glRec) GLR.listDepth(r.key + 12); onHill(v, (r.cx + 0.5) * CELL, (r.cy + 0.5) * CELL, () => drawOre(v, r.cx, r.cy, r.o, r.gem)); }
      if (glRec) GLR.listDepth(null);
    } else if (warp) {
      // (Only the chunks that show: the world box round a turned screen is about three times the screen.)
      const chunks = G.ground.chunks(sx, sy, sw, sh).filter((c) => { const b = c.box = warp.box(c); return b[2] > vx - 2 && b[0] < vx + VW + 2 && b[3] > vy - 2 && b[1] < vy + VH + 2; }).sort((a, b) => a.key - b.key);
      ores = [];
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        const c = idx(cx, cy), o = G.ore[c];
        if (o && onScr((cx + 0.5) * CELL, (cy + 0.5) * CELL, 40, 40, 40)) ores.push({ cx, cy, o, gem: G.gem[c], key: viewDepth((cx + 0.5) * CELL, (cy + 0.5) * CELL) + 40 });
      }
      ores.sort((a, b) => a.key - b.key);
      const oreAt = (r) => onHill(v, (r.cx + 0.5) * CELL, (r.cy + 0.5) * CELL, () => drawOre(v, r.cx, r.cy, r.o, r.gem));
      drawCh = (c, withOre) => {
        warp.set(c); G.ground.drawChunk(v, c, 't');
        if (withOre) { warp.flat(); for (const r of ores) { const x = (r.cx + 0.5) * CELL, y = (r.cy + 0.5) * CELL; if (x >= c.X0 && x < c.X1 && y >= c.Y0 && y < c.Y1) oreAt(r); } warp.set(c); }
        G.ground.drawChunk(v, c, 'd');
      };
      let j = 0;
      for (const c of chunks) {
        if (j < ores.length && ores[j].key < c.key) { warp.flat(); while (j < ores.length && ores[j].key < c.key) oreAt(ores[j++]); }
        drawCh(c, false);
      }
      warp.flat();
      while (j < ores.length) oreAt(ores[j++]);
      occs = chunks.filter((c) => warp.fitOf(c).occ);
    } else {
      G.ground.draw(v, 't', sx, sy, sw, sh, sx, sy);
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {   // ore
        const c = idx(cx, cy), o = G.ore[c];
        if (o && onScr((cx + 0.5) * CELL, (cy + 0.5) * CELL, 40, 40, 40)) drawOre(v, cx, cy, o, G.gem[c]);
      }
      G.ground.draw(v, 'd', sx, sy, sw, sh, sx, sy);
    }
    // (not under WebGL: its ground goes on past the edge, gl.js drawGhosts, so there is no hard line to soften; the 2D way keeps it)
    if (past && !glRec) edgeSeam(v, ox, oy, bw, bh);
    // Walls and gates on explored ground (art.js wallPic). A gate stands open while one of its own alliance is beside it.
    const wallsHere = [];   // (sorted in with the units below, art.js drawWallIso)
    if (G.wallN) {
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        const c = idx(cx, cy), id = G.wall[c];
        if (!id || !G.seen[c]) continue;
        const wt = G.wallTeam[c], d = WALL_BY_ID[id], tm = G.teams[wt];
        let mask = (cy > 0 && G.wall[c - MAP] ? 1 : 0) | (cx < MAP - 1 && G.wall[c + 1] ? 2 : 0) | (cy < MAP - 1 && G.wall[c + MAP] ? 4 : 0) | (cx > 0 && G.wall[c - 1] ? 8 : 0);
        // Diagonal joins (16 NE, 32 SE, 64 SW, 128 NW): a piece touching another only at a corner, a diagonal wall.
        if (!d.gate) for (const [dx, dy, bit] of WALL_DIAG) {
          const x = cx + dx, y = cy + dy;
          // (A gate's middle only when it lies diagonally this way: the wall runs on into it. A gate's end any way: it draws a
          // stub of wall out to that corner, art.js drawWallIso.)
          const k = idx(x, y), wd = inMap(x, y) && WALL_BY_ID[G.wall[k]];
          if (wd && !G.wall[idx(x, cy)] && !G.wall[idx(cx, y)] && (!wd.gate || G.wall[k] === 6 || gateDiag(k) === dx * dy)) mask |= bit;
        }
        let open = 0, gm = 0;
        if (d.gate) {                                                       // its barrier sinks and rises over about a third of a second (looks only)
          // The three cells of a gate are drawn as one and open as one, when one of its alliance is beside any of it.
          const cs = gateCells(c), xs = cs.map(cellX), ys = cs.map(cellY), now = performance.now();
          const bx0 = Math.min(...xs) * CELL - 22, by0 = Math.min(...ys) * CELL - 22, bx1 = (Math.max(...xs) + 1) * CELL + 22, by1 = (Math.max(...ys) + 1) * CELL + 22;
          const want = G.entities.some((e) => e.alive && e.kind === 'unit' && !isAirborne(e) && e.x > bx0 && e.x < bx1 && e.y > by0 && e.y < by1 && alliedSides(e.team, wt)) ? 1 : 0;
          let s = gateAnim.get(c);
          if (!s || now - s.t > 1000) gateAnim.set(c, s = { v: want, t: now });
          const step = (now - s.t) / 350; s.t = now;
          s.v = want > s.v ? Math.min(1, s.v + step) : Math.max(0, s.v - step);
          open = Math.round(s.v * GATE_STEPS);
        }
        wallsHere.push({ kind: 'wall', c, cx, cy, x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, id, mask, gm, open, col: tm ? tm.pal.main : '#888', hurt: G.wallHp[c] < d.hp / 2 });
      }
    }
    // Destroyed bridge spans: water and broken ends over the painted bridge (art.js spanRuin).
    for (const s of G.spans || []) if (!s.alive && s.x > ox - 400 && s.x < ox + bw + 400 && s.y > oy - 400 && s.y < oy + bh + 400) { const p = spanRuin(s); v.drawImage(p.c, p.x, p.y); }
    const x0 = ox - 80, y0 = oy - 80, x1 = ox + bw + 80, y1 = oy + bh + 80;
    const inView = (e) => e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1 && onScr(e.x, e.y);
    for (const fx of G.effects) if ((fx.type === 'husk' || fx.type === 'corpse') && fx.t >= 0 && onScr(fx.x, fx.y)) { if (glRec) GLR.listDepth(viewDepth(fx.x, fx.y) + 10 + craterSink(fx.x, fx.y)); onHill(v, fx.x, fx.y, () => drawEffect(v, fx)); }
    if (glRec) GLR.listDepth(null);
    const treeShows = (x, y) => onScr(x, y, 60, 30, 90);
    lap('gnd');   // the ground, ore, walls' list, wrecks and bodies
    let trees = DIAG.flags.noveg ? [] : treesInView(v, ox - 20, oy - 4, ox + bw + 20, oy + bh + 40, treeShows, true);   // (diag.js noveg: none drawn)   // swaying in the wind, burning (art.js): sorted in with the units below
    if (past && !DIAG.flags.noveg) for (const t of rimInView(v, ox - 20, oy - 4, ox + bw + 20, oy + bh + 40, treeShows, true)) trees.push(t);   // the woods past the map's edge
    trees = isoTreeBlocks(v, trees, rimTrees(), vx, vy, VW, VH);   // their shadows; in a far view still trees come from cached blocks (art.js)
    lap('tsh');   // tree shadows and the far view's cached tree blocks

    // An effect on the screen: tracers and Tesla bolts by either end or their middle (a gun just off the screen firing into
    // it), a lightning bolt by its landing spot with room for its top, which is drawn up to about 230 px to the side.
    const fxShows = (fx) => fx.x2 !== undefined
      ? onScr(fx.x, fx.y, 120, 100, 400) || onScr(fx.x2, fx.y2, 120, 100, 400) || onScr((fx.x + fx.x2) / 2, (fx.y + fx.y2) / 2, 120, 100, 400)
      : onScr(fx.x, fx.y, fx.type === 'bolt' ? 360 : 120, 100, 400);
    const ground = [], air = [], underDeck = [];
    for (const e of G.entities) {
      if (!inView(e) || !visibleToPlayer(e)) continue;
      // Parked aircraft too, so they show on top of their Helipad or Airfield.
      if (e.kind === 'unit' && e.cls === 'air') air.push(e);
      else if (e.kind === 'unit' && e.def.naval && decksOver(e)) underDeck.push(e);   // (a ship under a bridge: below)
      else ground.push(e);
    }
    // Village houses on explored ground (world.js genVillage), sorted in with everything else.
    for (const t of trees) ground.push(t);
    for (const w of wallsHere) ground.push(w);
    for (const h of G.houses || []) if (h.alive && houseSeen(h) && h.x > x0 - 60 && h.x < x1 + 60 && h.y > y0 - 60 && h.y < y1 + 120) ground.push(h);
    for (const p of G.props || []) if (inView(p) && G.seen[cellOfPos(p.x, p.y)]) ground.push(p);
    // Structures coming down (world.js fallDown), sorted in as the structure was.
    for (const fx of G.effects) if (fx.type === 'fall' && fx.t >= 0 && inView(fx) && G.seen[cellOfPos(fx.x, fx.y)]) ground.push({ kind: 'fall', fx, cx: fx.cx, cy: fx.cy, w: fx.w, h: fx.h, x: fx.x, y: fx.y });
    lap('list');
    lookView = v; cliffItems(ground, x0, y0, x1, y1, onScr);   // tall rock (look.js prototype, off by default)
    // Ships under a bridge (art.js decksOver): drawn now, after the ground and its moving water (cliffItems: look.js drawWater); then the raised bridges (art.js drawBridges) over them.
    // Units on a deck are drawn later with everything else, lifted to its height (look.js standLift), on top.
    for (const e of underDeck) { if (glRec) GLR.listDepth(viewDepth(e.x, e.y) + 10 + e.def.size.len); onHill(v, e.x, e.y, () => drawUnit(v, e, G.t)); }
    if (glRec) GLR.listDepth(null);
    drawBridges(v, ox - 60, oy - 60, ox + bw + 60, oy + bh + 60);
    lap('crag');   // the crags in view found (and any made)
    for (const f of G.folk || []) if (f.st !== 'in' && inView(f) && G.seen[cellOfPos(f.x, f.y)]) ground.push({ kind: 'folk', v: f, y: f.y });
    for (const c of G.hens || []) if (inView(c) && G.seen[cellOfPos(c.x, c.y)]) ground.push({ kind: 'hen', v: c, y: c.y });
    if (G.birds) drawBirds(v, false, x0, y0, x1, y1);   // pigeons on the ground
    // Back to front on the screen. A structure sorts by a point 0.4 of the way into its footprint, so a unit beside
    // one of its front walls is drawn in front of it and one by its back walls behind it.
    // A structure sorts by its footprint's front corner. Anything standing beside one is in front of it when it is nearer
    // the camera than the closest point of the footprint (beside a front wall), and is then moved to just after it;
    // otherwise (beside a back wall) it is already before it.
    const big = (e) => e.kind === 'bld' || e.kind === 'house' || e.kind === 'fall';
    const posOf = (e) => (e.kind === 'folk' || e.kind === 'hen' ? e.v : e);
    for (const e of ground) {
      if (big(e)) {
        const x0 = e.cx * CELL, y0 = e.cy * CELL, x1 = x0 + e.w * CELL, y1 = y0 + e.h * CELL;
        e._key = Math.max(viewDepth(x0, y0), viewDepth(x1, y0), viewDepth(x0, y1), viewDepth(x1, y1));
      } else { const p = posOf(e); e._key = viewDepth(p.x, p.y); }
    }
    const NEAR = CELL * 1.5;
    // (Only what stands within NEAR of each structure is looked at: the things in view by cell, as zoomed out
    // thousands of trees and units against a hundred structures cost a PC 10 ms and more a frame.)
    const byCell = new Map(), CK = (x, y) => (y + 512) * 4096 + x + 512;
    for (const e of ground) {
      if (big(e)) continue;
      const p = posOf(e), k = CK(Math.floor(p.x / CELL), Math.floor(p.y / CELL)), l = byCell.get(k);
      if (l) l.push(e); else byCell.set(k, [e]);
    }
    for (const b of ground) {
      if (!big(b)) continue;
      const x0 = b.cx * CELL, y0 = b.cy * CELL, x1 = x0 + b.w * CELL, y1 = y0 + b.h * CELL;
      const gx1 = Math.floor((x1 + NEAR) / CELL), gy1 = Math.floor((y1 + NEAR) / CELL);
      for (let gy = Math.floor((y0 - NEAR) / CELL); gy <= gy1; gy++) for (let gx = Math.floor((x0 - NEAR) / CELL); gx <= gx1; gx++) for (const e of byCell.get(CK(gx, gy)) || []) {
        if (e._key > b._key) continue;
        const p = posOf(e);
        if (p.x < x0 - NEAR || p.x > x1 + NEAR || p.y < y0 - NEAR || p.y > y1 + NEAR) continue;
        const nx = Math.max(x0, Math.min(x1, p.x)), ny = Math.max(y0, Math.min(y1, p.y));
        if (viewDepth(p.x, p.y) > viewDepth(nx, ny)) e._key = b._key + 0.01;
      }
    }
    depthSort(ground);
    v.upright = true;   // from here on, pictures, pixels and labels stand upright (art.js uprightCtx)
    lap('list');   // tree shadows, the lists and the sort
    // Each on the raised ground (look.js onHill): a structure or house at the middle of its footprint.
    const hillAt = (e) => (big(e) ? [(e.cx + e.w / 2) * CELL, (e.cy + e.h / 2) * CELL] : [posOf(e).x, posOf(e).y]);
    const drawOne = (e, v) => {   // (v: the view canvas, or gl.js's recorder while WebGL draws the list)
      if (e.kind === 'bld') { if (!e.def.camo) drawFoundation(v, e); drawStructure(v, e, G.t); lookAlive(v, e); lap('bld'); DP.nBld++; }   // (lookAlive: lookfx.js, living structures)
      else if (e.kind === 'house') { drawHouse(v, e); lap('bld'); DP.nBld++; }
      else if (e.kind === 'fall') { drawFall(v, e.fx); lap('bld'); }
      else if (e.kind === 'prop') { drawProp(v, e); lap('misc'); }
      else if (e.kind === 'folk') { drawFolk(v, e.v); lap('misc'); }
      else if (e.kind === 'hen') { drawHen(v, e.v); lap('misc'); }
      else if (e.kind === 'wall') { drawWallIso(v, e); lap('bld'); }
      else if (e.kind === 'cliff') { drawCliff(v, e); lap('bld'); }
      else { drawUnit(v, e, G.t); lap('unit'); DP.nUnit++; }
    };
    // On the raised ground, a chunk that hides ground behind it (occs) is drawn again just before the first thing standing
    // less than 6 px behind its back corner, if something drawn before it (further back) shows where it does (drawnBox).
    let oi = 0;
    const drawn = [];
    const drawnBox = (e) => {
      if (big(e)) return bldBox(e);
      const [hx, hy] = hillAt(e), [X, Y] = toView(...hillPt(hx, hy));
      if (e.kind === 'cliff') { const k = e.p.sx !== undefined ? e.p.k || 1 : 1; return [X + e.p.X0, Y + e.p.Y0, X + e.p.X0 + (e.p.w || e.p.c.width) / k, Y + e.p.Y0 + (e.p.h || e.p.c.height) / k]; }   // (an HD baked crag: w, h in its sheet's pixels)
      return [X - 30, Y - (e.kind === 'tree' ? 90 : 70), X + 30, Y + 12];
    };
    const reHill = (c) => {
      const b = c.box;
      if (!drawn.some((d) => d[0] < b[2] && d[2] > b[0] && d[1] < b[3] && d[3] > b[1])) return;
      const up = v.upright; v.upright = false;
      drawCh(c, true); toWorld(); v.upright = up;
    };
    // gl.js (stage 2): with the ground in WebGL, the list's pictures become WebGL quads (in this order, each tested against
    // the ground's depth at its base, so a hill hides what stands behind it: no reHill), the rest drawn on a layer above.
    const glList = glRec, lv = v;
    // Crags with WebGL: a run of them in the list is drawn in screen px from one transform change (look.js drawCliffAt).
    const fastCliff = glList && !occs, WM = fastCliff ? lv.getTransform() : null;
    let scr = false, scrUp = false;
    const toList = () => { if (scr) { lv.setTransform(WM); lv.upright = scrUp; scr = false; } };
    for (const e of ground) {
      if (occs) { while (oi < occs.length && occs[oi].key - 6 <= e._key) reHill(occs[oi++]); drawn.push(drawnBox(e)); }
      if (glList) GLR.listDepth(e._key + (big(e) ? 2 : e.kind === 'tree' ? 14 : e.kind === 'cliff' ? 16 : e.kind === 'unit' && e.def.naval ? 10 + e.def.size.len : 10 + craterSink(...hillAt(e))));   // (a ship reaches its length toward the camera from its middle: tested against the water that far in front, its near end was cut off)
      if (fastCliff && e.kind === 'cliff') {
        if (!scr) { scrUp = lv.upright; lv.upright = false; lv.setTransform(1, 0, 0, 1, 0, 0); scr = true; }
        drawCliffAt(lv, e, WM); lap('bld'); continue;
      }
      toList();
      if (e.kind === 'tree') { drawTree(lv, e); lap('tree'); DP.nTree++; continue; }   // (lifted in drawTree)
      const [hx, hy] = hillAt(e);
      if (e.kind === 'unit') { const [px, py] = emergePos(e); onHill(lv, hx, hy, () => drawOne(e, lv), standLift(px, py, e.def.naval)); }   // (on a ramp: look.js)
      else onHill(lv, hx, hy, () => drawOne(e, lv));
    }
    toList();
    // gl.js (stage 3): the recording goes on past the list: smoke, blasts, the edge's haze, shots, effects and aircraft are
    // WebGL quads too (shots and effects tested against the ground's depth at their spot), the frame put into the view after them.
    const glDepth = glList ? (d) => GLR.listDepth(d) : () => {};
    if (occs) while (oi < occs.length) reHill(occs[oi++]);
    glDepth(null);
    if (!DIAG.flags.nofx) lookSmoke(v);   // bigger smoke and fires over the units (look.js test)
    if (!DIAG.flags.nofx) lookFxOver(v);   // lookfx.js: steam, fireballs and debris over the units
    lap('misc');
    if (past) {   // haze over the outer woods past the map's edge
      const up = v.upright; v.upright = false; v.imageSmoothingEnabled = true;
      const P = EDGE_PAD; v.drawImage(edgeVeil(), -P * CELL, -P * CELL, (MAP + 2 * P) * CELL, (MAP + 2 * P) * CELL);
      if (glRec) soft('mist', (g) => edgeMist(g, ox, oy, bw, bh, onScr)); else edgeMist(v, ox, oy, bw, bh, onScr);
      v.imageSmoothingEnabled = false; v.upright = up;
    }
    lap('edge');
    glDepth(null);
    for (const e of ground) if (e.kind === 'bld' && e.type === 'ftur') { glDepth(e._key + 2); onHill(v, (e.cx + e.w / 2) * CELL, (e.cy + e.h / 2) * CELL, () => flameJet(v, e)); }
    // Shots, each moved up by the raised ground under it (look.js onHill).
    for (const p0 of G.projectiles) {
      if (p0.delay > 0) continue;
      const gx = p0.gy !== undefined ? p0.gx : p0.kind === 'bomb' ? p0.tx : p0.x, gy = p0.gy !== undefined ? p0.gy : p0.kind === 'bomb' ? p0.ty : p0.y;
      glDepth(viewDepth(gx, gy) + 10);
      onHill(v, gx, gy, () => drawShot(p0));
    }
    function drawShot(p) {
      if (p.gy !== undefined) { const [lx, ly] = liftPt(p.gx, p.gy, p.gy - p.y); p = { ...p, x: lx, y: ly }; }   // a lobbed shell or grenade: its height up the screen
      else if (p.kind === 'bomb') { const [lx, ly] = liftPt(p.tx, p.ty, p.ty - p.y); p = { ...p, x: lx, y: ly }; }   // falling on (tx, ty)
      else if (p.h0 !== undefined && p.kind !== 'fireball') { const h = projH(p), [lx, ly] = liftPt(p.x, p.y + h, h); p = { ...p, x: lx, y: ly }; }   // a shell or missile between its gun's height and its target's (world.js projH)
      const a = p.a || 0, ca = Math.cos(a), sa = Math.sin(a);
      if (p.kind === 'bomb') {
        v.fillStyle = 'rgba(0,0,0,0.35)'; v.fillRect(Math.round(p.tx - 1), Math.round(p.ty), 3, 2);
        v.fillStyle = '#1d1f18'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 2), 3, 5);
        return;
      }
      if (p.kind === 'lob') {
        v.fillStyle = 'rgba(0,0,0,0.3)'; v.fillRect(Math.round(p.gx - 1), Math.round(p.gy), 3, 2);   // shadow on the ground
        if (p.style === 'v2') {
          // The rocket, pointing along its flight as the camera sees it, with a flame at the tail. Drawn in screen pixels (standAt):
          // upright pixels have their positions turned and squashed like the ground, which laid the rocket on its side.
          const L = 6, k0 = Math.min(1, p.t / p.dur), m = v.getTransform();
          const hAt = (k) => p.z * (1 - k) + p.h * 4 * k * (1 - k);
          const scr = (k) => { const [wx, wy] = liftPt(p.sx + (p.tx - p.sx) * k, p.sy + (p.ty - p.sy) * k, hAt(k)); return [m.a * wx + m.c * wy, m.b * wx + m.d * wy]; };
          const A = scr(Math.max(0, k0 - 0.03)), B = scr(Math.min(1, k0 + 0.03)), dl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
          const bx = (B[0] - A[0]) / dl, by = (B[1] - A[1]) / dl, x = p.gx, y = p.gy;
          standAt(v, x, y, hAt(k0), () => {
            v.fillStyle = 'rgba(255,170,60,0.8)'; v.fillRect(Math.round(x - bx * (L + 2) - 1), Math.round(y - by * (L + 2) - 1), 3, 3);
            for (let i = -L; i <= L; i++) { v.fillStyle = i > L - 2 ? '#b8302a' : '#c9c7bd'; v.fillRect(Math.round(x + bx * i), Math.round(y + by * i), 2, 2); }
          });
        } else { v.fillStyle = '#2a2a24'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 2, 2); }
        return;
      }
      if (p.kind === 'grenade') {
        v.fillStyle = 'rgba(0,0,0,0.35)'; v.fillRect(Math.round(p.gx - 1), Math.round(p.gy), 3, 2);
        v.fillStyle = '#2d351c'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 3, 3);
        v.fillStyle = '#6f7d48'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 1, 1);
        return;
      }
      if (p.kind === 'fireball') { fireStream(v, p); return; }
      if (p.kind === 'torpedo') {   // just under the water: a dark body with a white trail of froth
        for (let i = 1; i <= 3; i++) { v.fillStyle = `rgba(230,240,242,${0.6 - i * 0.15})`; v.fillRect(Math.round(p.x - ca * (2 + i * 2)), Math.round(p.y - sa * (2 + i * 2)), 1, 1); }
        v.fillStyle = '#20262a'; v.fillRect(Math.round(p.x - ca * 1.5 - 0.5), Math.round(p.y - sa * 1.5 - 0.5), 2, 1); v.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
        return;
      }
      if (p.kind === 'depth') { v.fillStyle = '#2c2a24'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 2, 3); v.fillStyle = '#5a564a'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 1, 1); return; }
      if (p.kind === 'shell') { v.fillStyle = '#ffe9a0'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 2, 2); v.fillStyle = 'rgba(255,200,90,0.5)'; v.fillRect(Math.round(p.x - ca * 3), Math.round(p.y - sa * 3), 1, 1); }
      else if (p.kind === 'flak') { v.fillStyle = '#ffd36a'; v.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); }
      else if (p.atgm) {   // a long-range anti-tank missile: a slim white body, dark seeker, a bright motor
        if (p.drop > 0) { v.fillStyle = '#d8d6cc'; v.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 3, 2); return; }
        for (let i = -3; i <= 2; i++) { v.fillStyle = i >= 2 ? '#3a3a34' : '#eceae2'; v.fillRect(Math.round(p.x + ca * i), Math.round(p.y + sa * i), 2, 2); }
        v.fillStyle = '#ffd27a'; v.fillRect(Math.round(p.x - ca * 5 - 1), Math.round(p.y - sa * 5 - 1), 3, 3);
        v.fillStyle = '#ff8a2a'; v.fillRect(Math.round(p.x - ca * 7), Math.round(p.y - sa * 7), 2, 2);
      }
      else {
        v.fillStyle = '#d8d6cc'; v.fillRect(Math.round(p.x - ca * 2), Math.round(p.y - sa * 2), 2, 2);
        v.fillStyle = '#ff9a2a'; v.fillRect(Math.round(p.x - ca * 4), Math.round(p.y - sa * 4), 1, 1);
      }
    }
    for (const fx of DIAG.flags.nofx ? [] : G.effects) {   // (diag.js nofx: effects not drawn)
      if (!(fx.t >= 0 && fx.type !== 'husk' && fx.type !== 'corpse' && fx.type !== 'fall' && fx.type !== 'ordAtk' && fx.x > x0 && fx.x < x1 && fx.y > y0 && fx.y < y1 && fxShows(fx))) continue;
      DP.nFx++;
      // Up in the air (rising smoke and flames, world.js updateEffects): drawn that high straight up the screen; and on the
      // raised ground (look.js gLift; a tracer's or bolt's far end by the ground there).
      const gx = fx.x, gy = fx.y, hx = fx.x2, hy = fx.y2, L = (fx.lift || 0) + gLift(gx, gy) + deckLift(gx, gy), L2 = hx !== undefined ? gLift(hx, hy) : 0;
      glDepth(viewDepth(gx, gy) + 10);
      if (!L && !L2) { drawEffect(v, fx); continue; }
      [fx.x, fx.y] = liftPt(gx, gy, L);
      if (L2) [fx.x2, fx.y2] = liftPt(hx, hy, L2);
      try { drawEffect(v, fx); } finally { fx.x = gx; fx.y = gy; if (L2) { fx.x2 = hx; fx.y2 = hy; } }
    }
    lap('fx');   // shots and effects
    glDepth(null);
    air.sort((a, b) => (a.alt || 0) - (b.alt || 0) || a.y - b.y);
    for (const e of air) onHill(v, e.x, e.y, () => drawUnit(v, e, G.t));   // (above the raised ground under them)
    if (G.birds) drawBirds(v, true, x0, y0, x1, y1);   // pigeons in the air and on the church roof
    // The HUD (stage 5: with WebGL, recorded after the light and the weather, so the view and the screen's canvas need not
    // be cleared and scaled up over the whole screen for it: see the light pass's over() above).
    const hud = () => {
      // Bars, brackets and labels are drawn flat on the view plane (screen pixels), at their things' projected spots.
      v.upright = false;
      const onView = () => v.setTransform(1, 0, 0, 1, -vx, -vy);
      onView();
      // Bridge spans: health while under fire or while a ground target is being picked.
      for (const s of G.spans || []) {
        if (!G.seen[idx(Math.floor(s.x / CELL), Math.floor(s.y / CELL))]) continue;
        if (s.alive && (G.t - s.hitT < 3 || aimSpan)) drawHealth(v, s, ...toView(...liftPt(s.x, s.y, 2)), 40);
      }
      for (const h of G.houses || []) {
        if (!h.alive || !houseSeen(h) || !inView(h)) continue;
        const held = h.n && G.selection.some((u) => u.inHouse === h), bx = bldBox(h);
        if (held) brackets(v, ...bx);
        if (held || G.t - h.hitT < 3 || aimSpan) drawHealth(v, h, (bx[0] + bx[2]) / 2, bx[1] - 6, Math.min(40, h.w * 14));
      }
      // Attack confirmations (PC test build): over the units, with the selection brackets, so the target's sprite never hides them.
      for (const fx of G.effects) {
        if (fx.type !== 'ordAtk' || !(fx.t >= 0) || fx.x < x0 || fx.x > x1 || fx.y < y0 || fx.y > y1) continue;
        v.setTransform(VIEW.c, VIEW.s * VIEW.F, -VIEW.s, VIEW.c * VIEW.F, -vx, -vy);
        const gx = fx.x, gy = fx.y, L = gLift(gx, gy);
        if (L) [fx.x, fx.y] = liftPt(gx, gy, L);
        try { drawEffect(v, fx); } finally { fx.x = gx; fx.y = gy; }
        onView();
      }
      // Selection brackets and health bars.
      const selSet = new Set(G.selection), visK = UNITVIS.infK();   // (a big selection: includes() for every thing in view added up; visK: soldiers' drawn size)
      // (one pass over the things: the research, capture and PRIMARY bars below are picked out here and drawn after, in
      // the same order as before, when each had a pass of its own)
      const rs = G.teams[G.me].research, techs = [], caps = [], prims = [];
      for (const e of G.entities) {
        if (!inView(e) || !visibleToPlayer(e)) continue;
        if (e.kind === 'bld' && e.alive) {
          if (rs && e.type === 'tech' && e.team === G.me && e.buildT >= 1) techs.push(e);
          if (e.capture > 0) caps.push(e);
          if (e.primary && e.team === G.me) prims.push(e);
        }
        const sel = selSet.has(e);
        const recent = G.t - e.hitT < 3;
        if (e.rank && e.kind === 'unit') drawRank(v, e);
        if (!sel && !recent) continue;
        if (e.kind === 'bld') {
          const bx = bldBox(e);
          if (sel) brackets(v, ...bx);
          if (sel && e.team === G.me && e.rally && e.exitCell !== undefined) { toWorld(); drawRally(v, e, e.rally); onView(); }
          drawHealth(v, e, (bx[0] + bx[2]) / 2, bx[1] - 6, Math.min(48, e.w * CELL - 8));
        } else {
          const inf = e.cls === 'inf', ik = inf ? visK : 1, r = inf ? Math.round(e.def.r * INF_SCALE * ik) + 2 : e.def.r + 2, [xx, yy] = unitSpot(e, inf ? 8 * INF_SCALE * ik : 3);   // (brackets round what is drawn)
          if (sel) brackets(v, xx - r, yy - r - (inf ? 3 : 0), xx + r, yy + r + (inf ? 2 : 0));
          drawHealth(v, e, xx, yy - r - (inf ? 7 : 5), Math.max(10, r * 2));
        }
      }

      // Research under way: a bar under each of this side's Tech Centers.
      for (const e of techs) {
        const [tx, ty] = toView(...hillPt(e.cx * CELL + e.w * CELL / 2, e.cy * CELL + e.h * CELL - 3));
        v.fillStyle = 'rgba(0,0,0,0.7)'; v.fillRect(tx - 21, ty - 3, 42, 6);
        v.fillStyle = rs.stalled ? '#c98a2a' : '#5ab0ff'; v.fillRect(tx - 20, ty - 2, 40 * rs.progress, 4);
      }
      // A Construction Yard being captured (world.js CAPTURE_CY): a yellow bar over it, for both sides.
      for (const e of caps) {
        const [tx, ty] = toView(...hillPt(e.cx * CELL + e.w * CELL / 2, e.cy * CELL + e.h * CELL - 10));
        v.fillStyle = 'rgba(0,0,0,0.75)'; v.fillRect(tx - 23, ty - 4, 46, 8);
        v.fillStyle = Math.floor(G.t * 4) % 2 ? '#ffd23e' : '#f2a020'; v.fillRect(tx - 22, ty - 3, 44 * e.capture, 6);
      }
      // PRIMARY over the building new units come out of, when there is more than one of its type.
      for (const e of prims) {
        if (producersOfType(e).length < 2) continue;
        const [tx, ty] = toView(...hillPt(e.cx * CELL + e.w * CELL / 2, e.cy * CELL + e.h * CELL - 3));
        v.font = 'bold 7px monospace'; v.textAlign = 'center'; v.textBaseline = 'middle';
        v.fillStyle = 'rgba(0,0,0,0.65)'; v.fillRect(tx - 18, ty - 4.5, 36, 9);
        v.fillStyle = '#f2d24a'; v.fillText('PRIMARY', tx, ty + 0.5);
      }
      // Kill bounties (world.js bountyText): "+$n" in green, rising and fading over 1.6 s, upright on screen.
      for (const c of CASH_FX) {
        const a = G.t - c.t0;
        if (a < 0 || a > 1.6) continue;
        const [tx, ty] = toView(...hillPt(c.x, c.y));
        v.font = 'bold 10px monospace'; v.textAlign = 'center'; v.textBaseline = 'middle';
        v.globalAlpha = a < 1 ? 1 : 1.6 - a > 0 ? (1.6 - a) / 0.6 : 0;
        v.fillStyle = '#000'; v.fillText('+$' + c.n, tx + 1, ty - 16 - a * 14 + 1);
        v.fillStyle = '#7dff6a'; v.fillText('+$' + c.n, tx, ty - 16 - a * 14);
        v.globalAlpha = 1;
      }

      // Shroud: black where the player has never looked, softened at the edges.
      if (G.shroudDirty) {
        G.shroudDirty = false;
        const d = shroudImg.data;
        let dark = 0;
        for (let i = 0; i < NCELLS; i++) { if (G.seen[i]) d[i * 4 + 3] = 0; else { d[i * 4 + 3] = 255; dark++; } }
        shroudDark = dark;
        sctx.putImageData(shroudImg, 0, 0);
      shroudCanvas._ver = (shroudCanvas._ver || 0) + 1; shroudCanvas._own = true;   // (gl.js: changed, upload it again; a texture of its own)
      }
      toWorld();
      v.imageSmoothingEnabled = true;
      // Only the part of the box on the map: Safari (iPhone) stretches and shifts a picture whose source rectangle runs
      // past its edges instead of clipping it, so the fog slid about while scrolling near the map's edges.
      const fx0 = Math.max(0, ox), fy0 = Math.max(0, oy), fx1 = Math.min(WORLD, ox + bw), fy1 = Math.min(WORLD, oy + bh);
      // (shroudDark: unexplored cells left; none, and there is no fog to draw. Zoomed out on the raised ground, going over
      // every chunk in view for it was ~8 ms a frame: owner's PC, 2026-11-22)
      if (fx1 > fx0 && fy1 > fy0 && shroudDark) {
        if (warp) {   // on the raised ground, in chunks (look.js hillWarp); only where some of it is dark
          // Overlapping only where a neighbouring chunk's plane does not meet this one's (look.js hillLaps): an overlap
          // of the soft, part see-through fog is darkened twice, which drew a diamond grid of lines.
          warp.each(fx0, fy0, fx1, fy1, (X0, Y0, X1, Y1) => {
            const [l, t, r, b] = hillLaps(X0, Y0, X1, Y1);
            v.drawImage(shroudCanvas, X0 / CELL, Y0 / CELL, (X1 - X0) / CELL, (Y1 - Y0) / CELL, X0 - l, Y0 - t, X1 - X0 + l + r, Y1 - Y0 + t + b);
          }, shroudClear);
        } else v.drawImage(shroudCanvas, fx0 / CELL, fy0 / CELL, (fx1 - fx0) / CELL, (fy1 - fy0) / CELL, fx0, fy0, fx1 - fx0, fy1 - fy0);
      }
      v.imageSmoothingEnabled = false;
      if (Chat.busy) { onView(); Chat.drawView(v, (x, y) => toView(...hillPt(x, y))); toWorld(); }   // allies' map pings (chat.js)

  drawPlacement(v);
    };
    // gl.js (stage 4): the light pass (the mood, the night, the lights; the pictures' lit sides from their normal maps), then
    // what goes over the light, drawn in the view's pixels through the same recording: lamps, beacons, navigation lights,
    // searchlights, the pools by night, the storm's darkening, rain and snow, lightning (the 2D way draws them on the screen
    // after the view: see below, skipped when GLR.lit).
    if (glList) { const kk = cam.z * DPR, dnMap = MAPS[validMap(G.mapId)].daynight, still = G.paused || !!G.over;
      lap('air');   // aircraft and birds
      GLR.listEnd(realV, { vx, vy, cam: [vx, vy], sw: view.width, sh: view.height, over: (g) => {   // (the look's light over the view canvas, as the 2D way now draws it)
        lap('gpu');   // gl.js: the recorded frame handed to WebGL (flush, scene) and its light pass
        const night = dayNight(G.t).night, near = (x, y, m) => x > vx - m && y > vy - m && x < vx + VW + m && y < vy + VH + m;
        if (LOOK.light && !dnMap && LOOK.lamps) drawLamps(g, vx, vy, 1, G.t, near);
        if (dnMap) {
          if (night >= 0.01) navLights(g, vx, vy, 1, G.t, night, near, visibleToPlayer);
          drawLampsAlone(g, vx, vy, VW, VH, 1, G.t); drawSkyBeams(g, vx, vy, 1, G.t, night); lookNightPools(g, vx, vy, VW, VH, 1, night);
        }
        const wx = lookStorm.weather(still);
        lookStorm.dark(g);
        if (wx) drawWeather(g, wx, vx, vy, VW, VH, 1, G.t, still);
        lookStorm.flash(g, 1, still, vx, vy);
        lap('wthr');   // lamps, night lights, storm, rain and snow
        v = g; toWorld(); v.imageSmoothingEnabled = false; v.globalAlpha = 1; v.globalCompositeOperation = 'source-over';
        try { hud(); } finally { v = realV; }
        lap('bars');   // bars, labels, shroud and placement
      } });
      lap('gpu');   // (what went over the light, drawn into the lit frame)
      v = realV;
      toWorld(); v.imageSmoothingEnabled = false; v.globalAlpha = 1; v.globalCompositeOperation = 'source-over'; }

    lap('air');   // aircraft and birds
    if (!GLR.lit) hud();
    lap('bars');   // bars, labels, shroud and placement
    v.setTransform(1, 0, 0, 1, 0, 0);
    // The look's light (look.js drawLook) on the view canvas, at zoom 1, before it is scaled up to the screen: its blend
    // passes over the whole picture cost a phone far too much at the screen's own resolution (3 x 3 pixels a view pixel
    // on an iPhone), and its light is soft, so nothing shows the difference.
    // (gl.js: with WebGL this light is its light pass, GLR.lit.)
    const daynight = MAPS[validMap(G.mapId)].daynight;
    if (GLR.lit) { /* drawn already */ }
    else if (LOOK.light && !daynight) drawLook(v, vx, vy, VW, VH, 1, G.t);
    else if (LOOK.light && LOOK.mood) drawLook(v, vx, vy, VW, VH, 1, G.t, dayNight(G.t).night);   // the map's mood by day (look.js), fading out at night
    lap('night');

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = z < 1;
    const k = z * DPR;
    const sx2 = shakeAmp > 0.3 ? (Math.random() - 0.5) * 2 * shakeAmp * DPR : 0, sy2 = shakeAmp > 0.3 ? (Math.random() - 0.5) * 2 * shakeAmp * DPR : 0;
    // gl.js (stage 5): the WebGL frame onto its own canvas under this one, at the same spot; this one cleared over it.
    // The HUD is in the WebGL frame too, so the view is not put on the screen then (only this canvas cleared).
    if (GLR.lit && GLR.present(canvas, Math.round(-(cam.x - vx) * k + sx2), Math.round(-(cam.y - vy) * k + sy2), Math.round(VW * k), Math.round(VH * k), z < 1)) ctx.clearRect(0, 0, canvas.width, canvas.height);
    else {
      if (GLR.hide) GLR.hide(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(view, 0, 0, VW, VH, Math.round(-(cam.x - vx) * k + sx2), Math.round(-(cam.y - vy) * k + sy2), Math.round(VW * k), Math.round(VH * k));
    }
    lap('blit');   // the view put on the screen
    if (GLR.lit) { lap('night'); lap('wthr'); }   // (gl.js: lit, with the weather, in the view already)
    else {
    if (MAPS[validMap(G.mapId)].daynight) drawNight(ctx, cam.x, cam.y, canvas.width / k, canvas.height / k, k, G.t, visibleToPlayer);   // (art.js)
    if (MAPS[validMap(G.mapId)].daynight) drawLampsAlone(ctx, cam.x, cam.y, canvas.width / k, canvas.height / k, k, G.t);   // beacons and lit windows (look.js)
    if (MAPS[validMap(G.mapId)].daynight) drawSkyBeams(ctx, cam.x, cam.y, k, G.t, dayNight(G.t).night);   // the AA Gun's searchlight at night (look.js)
    if (MAPS[validMap(G.mapId)].daynight) lookNightPools(ctx, cam.x, cam.y, canvas.width / k, canvas.height / k, k, dayNight(G.t).night);   // light pools' colour at night (look.js)
    lap('night');
    const wx = lookStorm.weather(G.paused || !!G.over);   // a passing storm's heavier stand-in, or the battle's own weather (lookstorm.js)
    lookStorm.dark(ctx);
    if (wx) drawWeather(ctx, wx, cam.x, cam.y, canvas.width / k, canvas.height / k, k, G.t, G.paused || !!G.over);
    lookStorm.flash(ctx, k, G.paused || !!G.over, cam.x, cam.y);
    lap('wthr');
    }
    if (gesture && gesture.type === 'box' && gesture.moved) {
      const bx = Math.min(gesture.sx, gesture.ex) * DPR, by = Math.min(gesture.sy, gesture.ey) * DPR;
      ctx.strokeStyle = '#f2f2ea'; ctx.lineWidth = DPR;
      ctx.strokeRect(bx + 0.5, by + 0.5, Math.abs(gesture.ex - gesture.sx) * DPR, Math.abs(gesture.ey - gesture.sy) * DPR);
    } else if (gesture && gesture.type === 'box' && gesture.held) {
      ctx.strokeStyle = '#f2f2ea'; ctx.lineWidth = 2 * DPR;
      ctx.beginPath(); ctx.arc(gesture.sx * DPR, gesture.sy * DPR, 24 * DPR, 0, 7); ctx.stroke();
    }
  }

  // A dashed line from a building to its rally point and a small flag there.
  function drawRally(v, b, r) {
    const [sx, sy] = hillPt(cellX(b.exitCell) * CELL + CELL / 2, cellY(b.exitCell) * CELL + CELL / 2), [rx, ry] = hillPt(r.x, r.y);   // (on the raised ground: look.js)
    v.strokeStyle = 'rgba(94,224,96,0.85)'; v.lineWidth = 1;
    v.setLineDash([4, 3]); v.beginPath(); v.moveTo(sx, sy); v.lineTo(rx, ry); v.stroke(); v.setLineDash([]);   // (on the ground)
    v.fillStyle = '#5ee060'; v.beginPath(); v.arc(rx, ry, 2, 0, 7); v.fill();
    const [fx, fy] = onScreen(v, rx, ry, 0);   // the flag stands up the screen
    screenDraw(v, () => {
      v.strokeStyle = 'rgba(94,224,96,0.85)'; v.lineWidth = 1;
      v.beginPath(); v.moveTo(fx, fy); v.lineTo(fx, fy - 12); v.stroke();
      v.fillStyle = '#5ee060'; v.beginPath(); v.moveTo(fx, fy - 12); v.lineTo(fx + 7, fy - 9.5); v.lineTo(fx, fy - 7); v.fill();
    });
  }
  function drawPlacement(v) {
    const p = G.place;
    if (p && p.rally && p.x !== undefined) { drawRally(v, p.rally, p); return; }
    if (p && (p.power || p.guard) && p.x !== undefined) {
      const r = p.guard ? Math.max(...p.guard.filter((u) => u.alive).map(guardReach), CELL) : p.power === 'spy' ? POWERS.spy.reveal * CELL : p.power === 'cas' ? POWERS.cas.r : p.power === 'para' || p.power === 'assault' ? 40 : 60;
      onHill(v, p.x, p.y, () => {
        v.strokeStyle = p.guard ? '#5ee060' : '#ff5a4a'; v.lineWidth = 1;
        v.setLineDash([4, 3]); v.beginPath(); v.arc(p.x, p.y, r, 0, 7); v.stroke(); v.setLineDash([]);
        v.beginPath(); v.moveTo(p.x - 8, p.y); v.lineTo(p.x + 8, p.y); v.moveTo(p.x, p.y - 8); v.lineTo(p.x, p.y + 8); v.stroke();
      });
      return;
    }
    if (p && p.wall) {   // a line of wall: the cells it would take, green where a piece can stand
      if (p.ax === undefined) return;
      const team = G.teams[G.me], blds = buildingsOf(team.id);
      for (const c of wallLine(p.wall, p.ax, p.ay, p.bx, p.by)) {
        v.fillStyle = (WALLS[p.wall].gate ? gateCellOk(team, c, blds) : wallOk(team, c, blds)) ? 'rgba(90,230,110,0.45)' : 'rgba(220,40,30,0.45)';
        onHill(v, (cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL, () => v.fillRect(cellX(c) * CELL, cellY(c) * CELL, CELL, CELL));
      }
      v.strokeStyle = '#f2f2ea'; v.lineWidth = 1; onHill(v, (p.ax + 0.5) * CELL, (p.ay + 0.5) * CELL, () => v.strokeRect(p.ax * CELL + 0.5, p.ay * CELL + 0.5, CELL - 1, CELL - 1));
      return;
    }
    if (!p || p.cx === undefined) return;
    const d = BUILD_DEFS[p.type];
    const team = G.teams[G.me];
    p.ok = canPlace(team, p.type, p.cx, p.cy, 0);
    drawVar = team.variant | 0;
    const hx = (p.cx + d.w / 2) * CELL, hy = (p.cy + d.h / 2) * CELL;   // (on the raised ground, as the structure will stand: look.js)
    onHill(v, hx, hy, () => drawPlacing(v, p, d, team));
    // A defence: a dashed ring of its weapon's reach, measured from its middle as it aims (world.js updateBuilding)
    if (d.weapon) onHill(v, hx, hy, () => {
      v.strokeStyle = p.ok ? 'rgba(242,242,234,0.85)' : 'rgba(255,90,74,0.85)'; v.lineWidth = 1;
      v.setLineDash([4, 3]); v.beginPath(); v.arc(hx, hy, d.weapon.range, 0, 7); v.stroke(); v.setLineDash([]);
    });
  }
  function drawPlacing(v, p, d, team) {
    drawGhost(v, p.type, team.faction, p.cx, p.cy);
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
      const c = idx(p.cx + x, p.cy + y);
      const bad = !inMap(p.cx + x, p.cy + y) || (d.water ? !navFree(c) : G.block[c] || G.bld[c] || G.ore[c]) || G.resv[c];   // (a Naval Yard or Submarine Pen: open water)
      v.fillStyle = bad || !p.ok ? 'rgba(220,40,30,0.45)' : 'rgba(240,240,230,0.28)';
      v.fillRect((p.cx + x) * CELL, (p.cy + y) * CELL, CELL, CELL);
      v.strokeStyle = bad || !p.ok ? '#ff5a4a' : '#f2f2ea'; v.lineWidth = 1;
      v.strokeRect((p.cx + x) * CELL + 0.5, (p.cy + y) * CELL + 0.5, CELL - 1, CELL - 1);
    }
    if (d.exit) {
      const ex = (p.cx + Math.floor(d.w / 2)) * CELL, ey = (p.cy + d.h) * CELL;
      v.strokeStyle = '#d8b13a'; v.setLineDash([2, 2]); v.strokeRect(ex + 0.5, ey + 0.5, CELL - 1, CELL - 1); v.setLineDash([]);
    }
  }

  let radarT = 0;
  // The radar needs a working Radar Dome: none built shows a blank screen, low power takes it
  // offline. Without it the minimap shows static and cannot be used to move the camera.
  const radarDome = () => G.entities.some((e) => e.alive && e.kind === 'bld' && e.team === G.me && e.type === 'dome' && e.buildT >= 1 && e.sellT <= 0);
  const radarOn = () => !!G && ((radarDome() && !G.teams[G.me].low) || G.seen !== G.fog[G.me]);   // (map view, below: the radar works without a dome)
  let radarWas = null, radarNoise = null;
  // Minimap units: at least MM_DOT screen points across with a dark edge, in a vivid form of their side's colour,
  // so they show on snow, rock and sand alike.
  const MM_DOT = 1.6;
  const vivid = new Map();   // a palette's light colour -> the same hue, full and bright
  function vividOf(hex) {
    let c = vivid.get(hex);
    if (c) return c;
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    const h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    vivid.set(hex, c = `hsl(${Math.round(h * 60)},100%,60%)`);
    return c;
  }
  function drawRadar(dt) {
    radarT -= dt;
    if (radarT > 0 || !G) return;
    radarT = 0.2;
    const Wr = radar.width, Hr = radar.height, k = Wr / MAP, on = radarOn();
    if (radarWas !== null && on !== radarWas && !G.over) eva(on ? 'Radar online' : 'Radar offline');
    radarWas = on;
    lookRadar(on);   // lookfx.js: the steel sidebar's static when the radar comes online
    if (!on) {
      // The static: four frames made once per radar size and cycled. (Drawn speck by speck every 0.2 s, with a new
      // colour string each, it took tens of milliseconds a time on a phone, and made the start menu slow to answer.)
      if (!radarNoise || radarNoise.w !== Wr || radarNoise.h !== Hr) {
        radarNoise = { w: Wr, h: Hr, i: 0, frames: [] };
        for (let f = 0; f < 4; f++) {
          const c = document.createElement('canvas'); c.width = Wr; c.height = Hr;
          const x = c.getContext('2d');
          x.fillStyle = '#0a0e0a'; x.fillRect(0, 0, Wr, Hr);
          for (let a = 0; a < 6; a++) {   // six shades instead of a new colour per speck
            x.fillStyle = `rgba(150,190,150,${(a + 0.5) * 0.03})`;
            for (let i = 0; i < Wr * Hr / 360; i++) x.fillRect(Math.random() * Wr, Math.random() * Hr, DPR, DPR);
          }
          radarNoise.frames.push(c);
        }
      }
      rctx.drawImage(radarNoise.frames[radarNoise.i = (radarNoise.i + 1) % 4], 0, 0);
      rctx.fillStyle = 'rgba(120,220,120,0.7)'; rctx.font = `${Math.round(11 * DPR)}px monospace`; rctx.textAlign = 'center'; rctx.textBaseline = 'middle';
      rctx.fillText(radarDome() ? 'RADAR OFFLINE' : 'NO RADAR', Wr / 2, Hr / 2);
      return;
    }
    rctx.imageSmoothingEnabled = false;
    rctx.drawImage(miniTerrain, 0, 0, Wr, Hr);
    for (let i = 0; i < NCELLS; i++) if (G.ore[i] && G.seen[i]) { rctx.fillStyle = G.gem[i] ? '#a58cff' : '#c9a227'; rctx.fillRect(cellX(i) * k, cellY(i) * k, Math.ceil(k), Math.ceil(k)); }
    if (G.wallN) for (let i = 0; i < NCELLS; i++) if (G.wall[i] && G.seen[i]) { rctx.fillStyle = WALL_BY_ID[G.wall[i]].gate ? '#d8b024' : '#9a9c98'; rctx.fillRect(cellX(i) * k, cellY(i) * k, Math.ceil(k), Math.ceil(k)); }
    for (const h of G.houses || []) {   // village houses: in the colours of the side holding one
      if (!h.alive || !houseSeen(h)) continue;
      rctx.fillStyle = h.n && G.teams[h.team] ? G.teams[h.team].pal.main : '#b9ab8e';
      rctx.fillRect(h.cx * k, h.cy * k, h.w * k, h.h * k);
    }
    const dot = Math.max(MM_DOT * DPR, k * 1.2), edge = Math.max(1, Math.round(DPR * 0.4));
    for (const e of G.entities) {
      if (!visibleToPlayer(e)) continue;
      if (e.kind === 'bld') { rctx.fillStyle = G.teams[e.team].pal.main; rctx.fillRect(e.cx * k, e.cy * k, e.w * k, e.h * k); }
    }
    for (const e of G.entities) {   // units over structures, each with a dark edge
      if (e.kind === 'bld' || !visibleToPlayer(e)) continue;
      const x = Math.round(e.x / CELL * k - dot / 2), y = Math.round(e.y / CELL * k - dot / 2);
      rctx.fillStyle = 'rgba(0,0,0,0.85)'; rctx.fillRect(x - edge, y - edge, dot + 2 * edge, dot + 2 * edge);
      rctx.fillStyle = vividOf(G.teams[e.team].pal.light); rctx.fillRect(x, y, dot, dot);
    }
    rctx.drawImage(shroudCanvas, 0, 0, Wr, Hr);
    Chat.drawRadar(rctx, Wr / WORLD, DPR);   // allies' map pings (chat.js)
    rctx.strokeStyle = '#f2f2ea'; rctx.lineWidth = Math.max(1, DPR);
    rctx.beginPath();   // what the screen shows: a diamond on the map in the iso view
    [[0, 0], [W, 0], [W, H], [0, H]].forEach(([sx, sy], i) => { const p = s2w(sx, sy); rctx[i ? 'lineTo' : 'moveTo'](p.x / CELL * k, p.y / CELL * k); });
    rctx.closePath(); rctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // Selection & commands
  // ---------------------------------------------------------------------------
  // What is under a tap or click. Structures count from their footprint up through the walls and
  // roof drawn above it. A unit in front of a structure wins the tap: structures rank a little
  // lower, but that never stops a tap squarely on one from picking it, at any zoom.
  // (In the iso view the tap is measured on the view plane, where things are drawn.)
  // A structure on the view plane: its footprint's outline and the walls and roof drawn above it.
  function bldBox(e) {
    const xs = [], ys = [];
    for (const [x, y] of [[e.cx, e.cy], [e.cx + e.w, e.cy], [e.cx, e.cy + e.h], [e.cx + e.w, e.cy + e.h]]) { const p = toView(x * CELL, y * CELL); xs.push(p[0]); ys.push(p[1]); }
    const L = gLift((e.cx + e.w / 2) * CELL, (e.cy + e.h / 2) * CELL);   // (on the raised ground: look.js)
    return [Math.min(...xs), Math.min(...ys) - CELL * 0.8 * VK - L, Math.max(...xs), Math.max(...ys) - L];
  }
  // A unit on the view plane, raised by its height and h more.
  const unitSpot = (e, h) => toView(...liftPt(e.x, e.y, (e.alt || 0) + (h || 0) + (e.cls === 'air' ? gLift(e.x, e.y) : standLift(e.x, e.y, e.def && e.def.naval))));   // (on a ramp: look.js)
  function pick(wx, wy, slop) {
    const [X, Y] = toView(...hillPt(wx, wy)), infK = UNITVIS.infK();   // (the tap's spot: s2w gives the point on the raised ground)
    let best = null, bd = Infinity;
    for (const e of G.entities) {
      if (!e.alive || !visibleToPlayer(e) || (e.def && e.def.scripted)) continue;
      let d, rank;
      if (e.kind === 'bld') {
        const [bx0, by0, bx1, by1] = bldBox(e);
        const dx = Math.max(bx0 - X, 0, X - bx1), dy = Math.max(by0 - Y, 0, Y - by1);
        d = Math.hypot(dx, dy); rank = d + 4;
      } else {
        // (soldiers drawn larger, art.js UNITVIS: the tap finds them where they are seen; input only, nothing in the battle changes)
        const ik = e.cls === 'inf' ? infK : 1, [ex, ey] = unitSpot(e, e.cls === 'inf' ? 3 * ik : 0);
        d = rank = Math.max(0, Math.hypot(X - ex, Y - ey) - e.def.r * ik);
      }
      if (d <= slop && rank < bd) { bd = rank; best = e; }
    }
    return best;
  }
  const ownUnits = () => G.selection.filter((e) => e.alive && e.kind === 'unit' && e.team === G.me);
  function select(list) { G.selection = list; }
  const producersOfType = (b) => G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === b.team && e.type === b.type && e.sellT <= 0);
  // The building of this type that new units come out of (as spawnUnit picks it).
  const activeProducer = (b) => { const l = producersOfType(b); return l.find((e) => e.primary) || l[l.length - 1]; };
  function marker(x, y, color) { G.effects.push({ type: 'ring', x, y, color, t: 0, life: 0.5 }); }
  // PC test build (PC_PROTO: build-single-file.py --pctest, or ?pcproto=1): prototypes for review, off in every other build.
  // Order confirmations: a move shows chevrons closing on the spot (art.js 'ordMove'), an attack red brackets closing on the
  // target ('ordAtk'); elsewhere the usual ring (marker).
  const PC_PROTO = !!(window.RH_BUILD && RH_BUILD.pctest) || /[?&]pcproto=1/.test(location.search);
  function confirmMark(kind, x, y, target) {
    if (!PC_PROTO) return marker(x, y, kind === 'move' ? '#3ed04a' : '#ff4a3a');
    if (kind === 'move') G.effects.push({ type: 'ordMove', x, y, t: 0, life: 0.5 });
    else G.effects.push({ type: 'ordAtk', x, y, r: target && target.def ? Math.max(11, target.kind === 'bld' ? target.w * CELL * 0.5 : (target.def.r || 6) + 5) : 10, t: 0, life: 0.8 });
  }

  let lastTap = null;
  // Attack ground (the ATTACK GROUND button): aimSpan holds the units waiting for the next tap, which orders them to
  // fire at that spot, or at the bridge span there (world.js commandAttackGround).
  let aimSpan = null, spanSig = '', wallArmed = null, aimMove = false;
  let aimDrop = null;   // UNLOAD AT: the loaded naval Transports waiting for the tap that says where to land them
  function setAimMove(on) { aimMove = !!on; ui.autoBtn.classList.toggle('amove', aimMove); }
  const WALL_SELL_GAP = 600;   // ms: a second tap on your own wall sooner than this is part of a double tap, not a confirmation
  // A click on the battlefield, in two parts (PC controls, 2026-12-02): resolveTap decides what the click would do and changes
  // nothing ({ cur, run }: cur is the cursor that order shows, run carries it out), so the mouse pointer's cursor (hoverCursor)
  // comes from the very same decision as the click. cur: 'arrow' (select or nothing), 'move', 'harvest' (Ore Trucks to ore),
  // 'attack', 'attackGround' (aimed at a spot or a wall), 'invalid' (refused). Outside the PC test build harvest shows the
  // move cursor and attackGround the attack one.
  function tap(sx, sy, shift, alt) { resolveTap(sx, sy, shift, alt).run(); }
  const NOOP = () => {};
  function resolveTap(sx, sy, shift, alt) {
    if (!G || G.over) return { cur: 'arrow', run: NOOP };
    const w = s2w(sx, sy);
    if (Chat.armed || (alt && Chat.canPing)) return { cur: 'arrow', run: () => Chat.ping(w.x, w.y) };   // a map ping for allies (chat.js)
    if (G.place) return { cur: 'arrow', run: () => placeTap(w) };
    if (aimMove) {   // Attack move (picked under the AUTO button): this tap is the spot; one trip, then it is off again
      const units = G.entities.filter((e) => e.kind === 'unit' && e.team === G.me && canAttackMove(e));
      if (!units.length) return { cur: 'invalid', run: () => { setAimMove(false); evaCalm('No units to send', 3); } };
      return { cur: 'attack', run: () => {
        setAimMove(false);
        commandAttackMove(units, w.x, w.y);
        confirmMark('attack', w.x, w.y); Sound.ack(units[0].cls === 'inf' ? 'attack' : units[0].cls);
        eva('Attack move');
      } };
    }
    if (aimDrop) {   // UNLOAD AT: this tap is where the Transports land their troops (world.js commandUnloadAt)
      const ships = aimDrop.filter((u) => u.alive && (u.cargo || []).length);
      return { cur: ships.length ? 'unload' : 'arrow', run: () => {
        aimDrop = null;
        if (!ships.length) return;
        if (commandUnloadAt(ships, w.x, w.y) !== false) { confirmMark('move', w.x, w.y); Sound.ack('veh'); }
      } };
    }
    // Attack ground: the waiting units are let go by any click (an enemy under it gets the usual attack order below).
    const aimed = aimSpan;
    const act = (cur, fn) => ({ cur, run: () => { if (aimed) aimSpan = null; if (fn) fn(); } });
    if (aimed) {
      const units = aimed.filter((u) => u.alive), hit = pick(w.x, w.y, (isTouch ? 16 : 6) / cam.z);
      if (units.length && !(hit && hit.team !== undefined && hostile(hit.team, G.me))) {
        return act('attackGround', () => { commandAttackGround(units, w.x, w.y); confirmMark('attack', w.x, w.y); Sound.ack(units[0].cls === 'inf' ? 'attack' : units[0].cls); });
      }
    }
    // Engineers: tap a destroyed bridge span to rebuild it, a damaged structure of your side or an ally's to repair it, or an
    // enemy structure to capture it (the rest of the selection attacks it meanwhile).
    const engs = G.selection.filter((u) => u.alive && u.kind === 'unit' && u.team === G.me && u.def.engineer);
    if (engs.length) {
      const down = spanAt(w.x, w.y), bld = pick(w.x, w.y, (isTouch ? 16 : 6) / cam.z);
      const job = down && !down.alive ? down : bld && bld.kind === 'bld' && engineerJob(engs[0], bld) ? bld : null;
      if (job) {
        const foe = job.kind === 'bld' && hostile(job.team, G.me);
        return act(foe ? 'attack' : 'move', () => {
          commandEngineer(engs, job);
          const rest = ownUnits().filter((u) => !u.def.engineer && u.def.weapon);
          if (foe && rest.length) commandAttack(rest, job);
          marker(job.x, job.y, hostile(job.team, G.me) ? '#ffd23e' : '#3ed04a'); Sound.ack('inf');
        });
      }
    }
    const slop = (isTouch ? 16 : 6) / cam.z;
    const e = pick(w.x, w.y, slop);
    const mine = ownUnits();
    // Your own transport under the tap with infantry selected: they board it (it comes down beside them).
    if (e && e.kind === 'unit' && e.alive && e.team === G.me && (e.def.lift || e.def.apc || e.def.ferry)) {
      const inf = mine.filter((u) => u !== e && boards(u, e));   // (a naval Transport takes vehicles too)
      if (inf.length) return act('move', () => { commandBoard(inf, e); marker(e.x, e.y, '#3ed04a'); Sound.ack('inf'); });
    }
    // A village house under the tap: infantry selected go in (if it is free or yours); your own garrison is selected
    // with nothing else to do; an enemy's is attacked.
    const hh = !e && (houseAt(w.x, w.y) || houseAt(w.x, w.y + CELL * 0.8));
    if (hh && houseSeen(hh)) {
      const inf = mine.filter((u) => canGarrison(u) && u.inHouse !== hh);
      if (inf.length && (!hh.n || hh.team === G.me)) {
        if (houseOpen(hh, G.me)) return act('move', () => { commandGarrison(inf, hh); marker(hh.x, hh.y, '#3ed04a'); Sound.ack('inf'); });
        return act('invalid', () => evaCalm('Building full', 3));
      }
      if (hh.n && hh.team === G.me) return act('arrow', () => { select(garrisonOf(hh)); Sound.play('click'); });
      const able = mine.filter((u) => !u.def.harvester && canTarget(u, hh));
      if (hh.n && hostile(hh.team, G.me) && able.length) return act('attack', () => { commandAttack(able, hh); marker(hh.x, hh.y, '#ff4a3a'); Sound.ack(able[0].cls === 'inf' ? 'attack' : able[0].cls); });
    }
    // A wall or gate under the tap (and nothing else): an enemy's is attacked by the selected fighters; your own,
    // with nothing selected, is taken down on a second tap for half its price.
    const wc = cellOfPos(Math.max(0, Math.min(WORLD - 1, w.x)), Math.max(0, Math.min(WORLD - 1, w.y)));
    if (!e && G.wallN && G.wall[wc] && G.seen[wc]) {
      const wd = WALL_BY_ID[G.wall[wc]];
      if (hostile(G.wallTeam[wc], G.me) || G.wallTeam[wc] === WALL_NEUTRAL) {   // (the map's own wall belongs to nobody)
        const able = mine.filter((u) => !u.def.harvester && (u.def.weapon || u.cls === 'air'));
        if (able.length) return act('attackGround', () => { commandAttackGround(able, w.x, w.y); confirmMark('attack', (cellX(wc) + 0.5) * CELL, (cellY(wc) + 0.5) * CELL); Sound.ack(able[0].cls === 'inf' ? 'attack' : able[0].cls); });
      } else if (G.wallTeam[wc] === G.me && !mine.length) {
        return act('arrow', () => {
          const now = performance.now();
          if (wallArmed && wallArmed.c === wc && now - wallArmed.t < WALL_SELL_GAP) return;   // a double tap or double click never sells: the second tap must be on its own
          if (wallArmed && wallArmed.c === wc && now - wallArmed.t < 5000) { wallArmed = null; sellWall(G.teams[G.me], cellX(wc), cellY(wc)); Sound.play('click'); }
          else { wallArmed = { c: wc, t: now }; evaCalm(`Tap again to take down this ${wd.gate ? 'Gate' : 'piece'} for $${Math.floor(wd.cost / 2)}`, 5); }
        });
      }
    }
    if (e && e.team === G.me) {
      if (e.kind === 'bld' && e.type === 'refinery' && mine.length && mine.every((u) => u.def.harvester)) {
        return act('move', () => { for (const u of mine) { u.hs = 'return'; u.dest = null; } marker(e.x, e.y, '#3ed04a'); });
      }
      // Damaged vehicles selected and your own Service Depot tapped: off for repairs.
      const fix = e.kind === 'bld' && e.def.depot ? mine.filter((u) => canService(u) && u.hp < u.maxHp) : [];
      if (fix.length) return act('move', () => { commandRepair(fix, e); marker(e.x, e.y, '#3ed04a'); Sound.ack('veh'); });
      return act('arrow', () => {
        const now = performance.now();
        const dbl = lastTap && now - lastTap.t < 350 && lastTap.type === e.type;
        lastTap = { t: now, type: e.type };
        if (dbl && e.kind === 'bld' && canRally(e) && producersOfType(e).length > 1) {
          setPrimary(e); select([e]); eva('Primary building set'); Sound.ack('veh'); return;
        }
        if (dbl && e.kind === 'unit') {
          const vx = cam.x, vy = cam.y, vw = W / cam.z, vh = H / cam.z;
          select(unitsOf(G.me).filter((u) => { const [x, y] = toView(...hillPt(u.x, u.y)); return u.type === e.type && !u.chute && x > vx && x < vx + vw && y > vy && y < vy + vh; }));
          return;
        }
        if (shift && e.kind === 'unit') {
          const i = G.selection.indexOf(e);
          if (i >= 0) G.selection.splice(i, 1); else select(mine.concat(e));
          return;
        }
        select([e]);
      });
    }
    if (mine.length) {
      if (e && e.team !== undefined && hostile(e.team, G.me)) {
        const able = mine.filter((u) => canTarget(u, e));
        if (able.length) return act('attack', () => { commandAttack(able, e); confirmMark('attack', e.x, e.y - (e.alt || 0), e); Sound.ack(able[0].cls === 'inf' ? 'attack' : able[0].cls); });
      }
      // Ore Trucks alone, over ore you can see: they go to harvest that field (world.js commandMove).
      const oc = cellOfPos(Math.max(0, Math.min(WORLD - 1, w.x)), Math.max(0, Math.min(WORLD - 1, w.y)));
      const harvest = mine.every((u) => u.def.harvester) && G.ore[oc] > 0 && G.seen[oc];
      return act(harvest ? 'harvest' : 'move', () => { commandMove(mine, w.x, w.y); Sound.ack(mine[0].cls); confirmMark('move', w.x, w.y); });
    }
    return act('arrow', () => select(e ? [e] : []));
  }

  // The battlefield cursors (PC controls, mouse only): four originals drawn here, made into 1x and 2x pictures at launch.
  // Hot spots: the arrow's tip, the others' middle. Touch never sees them (hoverCursor only follows a mouse).
  const CURSOR_SVG = (() => {
    const O = '#0a0c07';
    const arrow = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4ebc4"/><stop offset="0.55" stop-color="#c9b77a"/><stop offset="1" stop-color="#7e6d3c"/></linearGradient></defs><path d="M2 2 L2 25 L8 19.5 L12.5 29 L17.5 26.8 L13 17.5 L21 17.5 Z" fill="url(#g)" stroke="${O}" stroke-width="2"/><path d="M4 6 L4 20 L7.6 16.6" fill="none" stroke="#fffbe6" stroke-width="1.2" opacity="0.9"/><path d="M9.5 18.6 L13.6 27.4" stroke="#5a4c26" stroke-width="1"/>`;
    const mv = '<path d="M10 6 L16 9 L22 6"/><path d="M10 26 L16 23 L22 26"/><path d="M3 12.5 L8 16 L3 19.5"/><path d="M29 12.5 L24 16 L29 19.5"/>';
    const move = `<g stroke-linecap="square"><g stroke="${O}" stroke-width="5" fill="none">${mv}</g><g stroke="#56e85e" stroke-width="2.4" fill="none">${mv}</g><path d="M16 12.5 L23 16 L16 19.5 L9 16 Z" fill="none" stroke="${O}" stroke-width="4"/><path d="M16 12.5 L23 16 L16 19.5 L9 16 Z" fill="#1f6a25" fill-opacity="0.55" stroke="#b8ffb0" stroke-width="1.6"/><rect x="15" y="15" width="2" height="2" fill="#eaffe6"/></g>`;
    const arcs = '<path d="M8.2 11 A9.5 9.5 0 0 1 11 8.2"/><path d="M21 8.2 A9.5 9.5 0 0 1 23.8 11"/><path d="M23.8 21 A9.5 9.5 0 0 1 21 23.8"/><path d="M11 23.8 A9.5 9.5 0 0 1 8.2 21"/>';
    const attack = `<g fill="none"><g stroke="${O}" stroke-width="5">${arcs}<path d="M16 1 V10 M16 22 V31 M1 16 H10 M22 16 H31"/></g><g stroke="#ff3a2a" stroke-width="2.4">${arcs}<path d="M16 2 V10 M16 22 V30 M2 16 H10 M22 16 H30"/></g><path d="M16 3 V7 M3 16 H7" stroke="#ffd0b8" stroke-width="1"/></g><rect x="14" y="14" width="4" height="4" fill="${O}"/><rect x="15" y="15" width="2" height="2" fill="#ffe14a"/>`;
    const invalid = `<circle cx="16" cy="16" r="10.5" fill="${O}" fill-opacity="0.25" stroke="${O}" stroke-width="7"/><path d="M9 9 L23 23" stroke="${O}" stroke-width="7"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="#c9c7bb" stroke-width="3.4"/><path d="M9.6 9.6 L22.4 22.4" stroke="#e0412e" stroke-width="3.4"/><path d="M8.3 12 A9 9 0 0 1 12 8.3" fill="none" stroke="#fffdf0" stroke-width="1"/>`;
    // (PC test build) harvest: a gold ground cell with ore crystals and a scoop arrow down into it; attack ground: a red
    // ground diamond with corner brackets and a cross on the spot.
    const harvest = `<path d="M16 15 L28 21 L16 27 L4 21 Z" fill="#3a2a06" fill-opacity="0.6" stroke="${O}" stroke-width="4"/><path d="M16 15 L28 21 L16 27 L4 21 Z" fill="#6b4c0c" fill-opacity="0.55" stroke="#ffcf3a" stroke-width="1.8"/><path d="M11 21 l2 -3 l2 3 l-2 2 Z M17 22 l2 -3 l2 3 l-2 2 Z M14 24 l2 -2 l2 2 l-2 1.5 Z" fill="#7df0d0" stroke="${O}" stroke-width="0.8"/><path d="M16 2 V12 M11 8 L16 13 L21 8" fill="none" stroke="${O}" stroke-width="5" stroke-linecap="square"/><path d="M16 3 V12 M11.5 8 L16 12.5 L20.5 8" fill="none" stroke="#ffe27a" stroke-width="2.4" stroke-linecap="square"/>`;
    const gd = '<path d="M9 9.5 L5 16 L9 22.5 M23 9.5 L27 16 L23 22.5 M12.5 7.5 L16 5.5 L19.5 7.5 M12.5 24.5 L16 26.5 L19.5 24.5"/>';
    const attackGround = `<g fill="none" stroke-linecap="square"><g stroke="${O}" stroke-width="5">${gd}<path d="M12 12 L20 20 M20 12 L12 20"/></g><g stroke="#ff3a2a" stroke-width="2.4">${gd}</g><path d="M12 12 L20 20 M20 12 L12 20" stroke="#ffb020" stroke-width="2.4"/></g><path d="M2 16 H5 M27 16 H30" stroke="#ff3a2a" stroke-width="1.5"/>`;
    return { arrow: [arrow, 2, 2], move: [move, 16, 16], attack: [attack, 16, 16], invalid: [invalid, 16, 16], harvest: [harvest, 16, 21], attackGround: [attackGround, 16, 16] };
  })();
  // PC test build: the cursors and the command icons as pixel art: original drawings on a 32 x 32 grid (16 x 16 for the
  // 1x icons), a 1-pixel black outline round every shape as on the HUD, 2x pictures made by doubling the pixels.
  // Each is told apart by its outline alone: move, four chevrons closing in; attack, a round crosshair; harvest, an Ore
  // Truck with ore in its bed; attack ground, a crosshair laid flat on the ground (a diamond with an X); unload, an arrow
  // down onto a ground diamond; invalid, a crossed circle.
  const PIX = (() => {
    const PAL = { k: '#0a0b07', g: '#43d84c', G: '#c0ffb4', r: '#ff3a28', R: '#ffc4ae', y: '#ffcc2e', Y: '#fff1a6', o: '#93640a', c: '#5cf0cc', C: '#e0fff6', w: '#3e3e3a', W: '#a8a8a0', s: '#d2d0c4', S: '#fffdf2', a: '#ffa21e', b: '#20242a' };
    function make(S, draw) {
      const q = S / 32, px = new Map();
      const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < S && y < S) px.set(y * S + x, c); };
      const W = (w) => Math.max(1, Math.round((w || 2) * q));
      const dot = (x, y, c, w) => { const o = Math.floor((w - 1) / 2); for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) set(Math.round(x) - o + i, Math.round(y) - o + j, c); };
      const P = {
        line(x0, y0, x1, y1, c, w) { w = W(w); x0 *= q; y0 *= q; x1 *= q; y1 *= q; const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c, w); },
        path(pts, c, w) { for (let i = 1; i < pts.length; i++) P.line(...pts[i - 1], ...pts[i], c, w); },
        rect(x, y, w, h, c) { for (let i = Math.round(x * q); i < Math.round((x + w) * q); i++) for (let j = Math.round(y * q); j < Math.round((y + h) * q); j++) set(i, j, c); },
        poly(pts, c) { const Q = pts.map(([x, y]) => [x * q, y * q]); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const X = i + 0.5, Y = j + 0.5; let n = false; for (let a = 0, b = Q.length - 1; a < Q.length; b = a++) { const [xa, ya] = Q[a], [xb, yb] = Q[b]; if ((ya > Y) !== (yb > Y) && X < (xb - xa) * (Y - ya) / (yb - ya) + xa) n = !n; } if (n) set(i, j, c); } },
        ring(cx, cy, r, c, w, skip) { w = W(w); const n = Math.ceil(r * q * 9); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; if (!skip || !skip(t)) dot((cx + Math.cos(t) * r) * q, (cy + Math.sin(t) * r) * q, c, w); } },
        disc(cx, cy, r, c) { for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (Math.hypot(i + 0.5 - cx * q, j + 0.5 - cy * q) <= r * q) set(i, j, c); },
      };
      draw(P);
      const out = new Map(px);   // the outline: every empty pixel touching a drawn one
      for (const k of px.keys()) { const x = k % S, y = (k - x) / S; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < S && Y < S && !out.has(Y * S + X)) out.set(Y * S + X, 'k'); } }
      const cv = document.createElement('canvas'); cv.width = cv.height = S;
      const g = cv.getContext('2d');
      for (const [k, c] of out) { g.fillStyle = PAL[c]; g.fillRect(k % S, Math.floor(k / S), 1, 1); }
      return cv;
    }
    const D = {
      arrow: [2, 2, (P) => { P.poly([[2, 2], [2, 24], [7, 19], [11, 28], [15, 26], [11, 17], [19, 17]], 'S'); P.path([[4, 18], [4, 7]], 'W', 1); P.path([[9, 20], [12, 26]], 'W', 1); }],
      move: [16, 16, (P) => {
        for (const pts of [[[11, 2], [16, 6.5], [21, 2]], [[11, 30], [16, 25.5], [21, 30]], [[2, 11], [6.5, 16], [2, 21]], [[30, 11], [25.5, 16], [30, 21]]]) P.path(pts, 'g', 2);
        P.poly([[16, 11], [21, 16], [16, 21], [11, 16]], 'g'); P.poly([[16, 13], [19, 16], [16, 19], [13, 16]], 'G');
      }],
      attack: [16, 16, (P) => {
        const gap = (t) => { const m = t % (Math.PI / 2); return m < 0.32 || m > Math.PI / 2 - 0.32; };
        P.ring(16, 16, 9, 'r', 2, gap);
        P.ring(16, 16, 9, 'R', 1, (t) => gap(t) || t < 3.5 || t > 4.6);
        P.line(16, 2, 16, 8, 'r'); P.line(16, 24, 16, 30, 'r'); P.line(2, 16, 8, 16, 'r'); P.line(24, 16, 30, 16, 'r');
        P.rect(15, 15, 2, 2, 'y');
      }],
      harvest: [16, 17, (P) => {
        P.poly([[5, 11], [7.5, 5], [10, 11]], 'c'); P.poly([[9, 11], [12.5, 4], [16, 11]], 'c'); P.line(12.5, 6, 12.5, 9, 'C', 1);
        P.rect(3, 11, 15, 8, 'y'); P.rect(3, 11, 15, 1, 'Y'); P.rect(6, 14, 9, 1, 'o');
        P.rect(19, 8, 9, 11, 'y'); P.rect(19, 8, 9, 1, 'Y'); P.rect(22, 10, 4, 4, 'b');
        P.rect(2, 19, 27, 2, 'o');
        P.disc(8, 23, 3.4, 'w'); P.disc(23, 23, 3.4, 'w'); P.rect(7.5, 22.5, 1.5, 1.5, 'W'); P.rect(22.5, 22.5, 1.5, 1.5, 'W');
      }],
      attackGround: [16, 18, (P) => {
        P.path([[2, 18], [16, 11], [30, 18], [16, 25], [2, 18]], 'r', 2);
        P.line(16, 2, 16, 8, 'r'); P.line(16, 28, 16, 31, 'r');
        P.line(12, 16, 20, 20, 'a', 2); P.line(20, 16, 12, 20, 'a', 2);
      }],
      unload: [16, 22, (P) => {
        P.path([[3, 22], [16, 15.5], [29, 22], [16, 28.5], [3, 22]], 'g', 2);
        P.line(16, 2, 16, 18, 'g', 3); P.path([[9, 11], [16, 18], [23, 11]], 'g', 2);
        P.line(15, 3, 15, 15, 'G', 1);
      }],
      invalid: [16, 16, (P) => { P.ring(16, 16, 10, 's', 3); P.line(9, 9, 23, 23, 'r', 3); P.ring(16, 16, 10, 'S', 1, (t) => t < 3.4 || t > 4.4); }],
    };
    const url = (cv, k) => { if (k === 1) return cv.toDataURL('image/png'); const c = document.createElement('canvas'); c.width = c.height = cv.width * k; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(cv, 0, 0, c.width, c.height); return c.toDataURL('image/png'); };
    return {
      cursor: (n) => { const [hx, hy, d] = D[n], cv = make(32, d); return { one: url(cv, 1), two: url(cv, 2), hx, hy }; },
      icon: (n) => ({ one: url(make(16, D[n][2]), 1), two: url(make(32, D[n][2]), 1) }),
      names: Object.keys(D),
    };
  })();
  const cursorCss = {};   // name: the CSS cursor value, once its pictures are made
  function setCursor(name, one, two, hx, hy) {
    const probe = document.createElement('div');
    probe.style.cursor = `-webkit-image-set(url(${one}) 1x, url(${two}) 2x) ${hx} ${hy}, default`;
    cursorCss[name] = probe.style.cursor ? probe.style.cursor : `url(${one}) ${hx} ${hy}, default`;
  }
  if (!isTouch && PC_PROTO) for (const n of PIX.names) { const c = PIX.cursor(n); setCursor(n, c.one, c.two, c.hx, c.hy); }
  else if (!isTouch) for (const [name, [body, hx, hy]] of Object.entries(CURSOR_SVG)) {
    const img = new Image();
    img.onload = () => {
      const url = (k) => { const c = document.createElement('canvas'); c.width = c.height = 32 * k; c.getContext('2d').drawImage(img, 0, 0, 32 * k, 32 * k); return c.toDataURL('image/png'); };
      setCursor(name, url(1), url(2), hx, hy);
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`);
  }
  // The command buttons carry the same pictures (PC test build): ATTACK, ATTACK GROUND, UNLOAD AT.
  const BTN_ICON = { hunt: 'attack', span: 'attackGround', dropat: 'unload' };
  if (PC_PROTO && !isTouch) {
    const st = document.createElement('style');
    st.textContent = Object.values(BTN_ICON).map((n) => { const i = PIX.icon(n); return `.cmd-ico-${n}::before{content:"";display:inline-block;width:16px;height:16px;margin:0 5px -3px 0;image-rendering:pixelated;background:-webkit-image-set(url(${i.one}) 1x,url(${i.two}) 2x) center/16px 16px no-repeat}`; }).join('\n')
      + '\n#selBtns button[aria-pressed="true"].cmd-armed{outline:2px solid #ffd23e;outline-offset:-2px}';
    document.head.append(st);
  }
  // The mouse over the battlefield: each frame the cursor shows what a click there would do now (units move under a still
  // mouse). Not while a button is held (a box or a pan), placing (the ghost shows it) or with the menu up.
  const hover = { in: false, x: 0, y: 0, shift: false, alt: false };
  let cursorNow = '';
  function hoverCursor() {
    let cur = 'arrow';
    if (hover.in && !gesture && G && ui.menu.hidden) cur = resolveTap(hover.x, hover.y, hover.shift, hover.alt).cur;
    if (!PC_PROTO) cur = cur === 'harvest' || cur === 'unload' ? 'move' : cur === 'attackGround' ? 'attack' : cur;
    const css = cursorCss[cur] || '';
    if (css !== cursorNow) { cursorNow = css; canvas.style.cursor = css; }
  }

  function boxSelect(sx0, sy0, sx1, sy1, add) {
    const v = (sx, sy) => ({ x: cam.x + sx / cam.z, y: cam.y + sy / cam.z });   // (the box is on the view plane)
    const a = v(Math.min(sx0, sx1), Math.min(sy0, sy1)), b = v(Math.max(sx0, sx1), Math.max(sy0, sy1));
    const inBox = unitsOf(G.me).filter((u) => { const [x, y] = unitSpot(u); return !u.def.scripted && !u.inHouse && x > a.x && x < b.x && y > a.y && y < b.y; });
    const fighters = inBox.filter((u) => !u.def.harvester);
    const chosen = fighters.length ? fighters : inBox;
    if (add) select(Array.from(new Set(ownUnits().concat(chosen))));
    else if (chosen.length) select(chosen);
  }

  // ---------------------------------------------------------------------------
  // Structure placement
  // ---------------------------------------------------------------------------
  function beginPlace(type) {
    G.place = { type };
    select([]);
    const d = BUILD_DEFS[type];
    ui.placeText.textContent = `${isTouch ? 'Tap' : 'Click'} ${d.water ? 'open water' : ''} near your base to place the ${d.name}`.replace('  ', ' ');
    ui.placeOk.hidden = !isTouch;
    ui.placebar.hidden = false;
    refreshPlaceBtn();
  }
  // Airfield powers use the same bar: the first tap aims, a second tap (or LAUNCH) calls it in.
  function beginTarget(key) {
    G.place = { power: key };
    select([]);
    ui.placeText.textContent = key === 'assault' ? `${isTouch ? 'Tap' : 'Click'} where the troops should land` : `${isTouch ? 'Tap' : 'Click'} the map to target the ${POWERS[key].name}`;
    ui.placeOk.textContent = 'LAUNCH';
    ui.placeOk.hidden = !isTouch;
    ui.placebar.hidden = false;
    refreshPlaceBtn();
    eva('Select target');
  }
  // Guard: the next tap on the map is the area the selected units hold.
  function beginGuard(units) {
    if (!units.length) return;
    G.place = { guard: units };
    select([]);
    ui.placeText.textContent = `${isTouch ? 'Tap' : 'Click'} the area to guard`;
    ui.placeOk.hidden = true;
    ui.placebar.hidden = false;
  }
  // Rally: the next tap on the map is where this building's new units go.
  function beginRally(b) {
    G.place = { rally: b };
    ui.placeText.textContent = `${isTouch ? 'Tap' : 'Click'} where new units from this ${b.def.name} should go`;
    ui.placeOk.hidden = true;
    ui.placebar.hidden = false;
  }
  // Walls and gates: the first tap is where the line starts, the next where it ends (tap again to move the end),
  // then BUILD. The bar says how many pieces can stand and what they cost. It stays in wall mode for the next line.
  function beginWall(kind) {
    G.place = { wall: kind };
    select([]);
    ui.placeOk.textContent = 'BUILD';
    ui.placeOk.hidden = false;
    ui.placebar.hidden = false;
    wallBar();
  }
  function wallBar() {
    const p = G.place, d = WALLS[p.wall], team = G.teams[G.me];
    let n = 0, back = 0;
    if (p.ax !== undefined) {
      const blds = buildingsOf(team.id), cs = wallLine(p.wall, p.ax, p.ay, p.bx, p.by);
      n = cs.filter((c) => (d.gate ? gateCellOk(team, c, blds) : wallOk(team, c, blds))).length;
      if (d.gate) { n = n === 3 ? 1 : 0; back = gateRefund(team, cs); }   // over your own wall: those pieces come back at half price
    }
    const can = Math.min(n, Math.floor((team.credits + back) / d.cost));
    p.ok = can > 0;
    ui.placeText.textContent = p.ax === undefined ? (d.gate ? `${isTouch ? 'Tap' : 'Click'} where the middle of the Gate goes: it is three cells wide` : `${isTouch ? 'Tap' : 'Click'} where the ${d.name} start, then where they end`)
      : !n ? `${d.name} cannot stand there` : d.gate ? `Gate: $${d.cost}${back ? `, replacing your wall ($${back} back)` : ''}. ${isTouch ? 'Tap' : 'Click'} it again to turn it` : `${d.name}: ${can} ${can === 1 ? 'piece' : 'pieces'}, $${can * d.cost}${can < n ? ' (all you can afford)' : p.ax === p.bx && p.ay === p.by ? '. Tap where the line ends' : ''}`;
    refreshPlaceBtn();
  }
  function endPlace() { if (G) G.place = null; ui.placebar.hidden = true; ui.placeOk.textContent = 'PLACE'; clampCam(); }
  function ghostAt(w) {
    if (G.place.wall) return;
    if (G.place.power || G.place.guard || G.place.rally) { G.place.x = w.x; G.place.y = w.y; G.place.ok = true; refreshPlaceBtn(); return; }
    const d = BUILD_DEFS[G.place.type];
    G.place.cx = Math.round(w.x / CELL - d.w / 2);
    G.place.cy = Math.round(w.y / CELL - d.h / 2);
    G.place.ok = canPlace(G.teams[G.me], G.place.type, G.place.cx, G.place.cy, 0);
    refreshPlaceBtn();
  }
  function refreshPlaceBtn() { ui.placeOk.disabled = !(G.place && G.place.ok); }
  function confirmPlace() {
    const p = G.place;
    if (p && p.wall) {
      if (p.ax === undefined || !p.ok) return;
      placeWalls(G.teams[G.me], p.wall, p.ax, p.ay, p.bx, p.by);
      Sound.play('click');
      G.place = { wall: p.wall };
      setTimeout(() => { if (G && G.place && G.place.wall) wallBar(); }, 50);
      return;
    }
    if (p && p.guard) {
      const units = p.guard.filter((u) => u.alive);
      if (p.x === undefined || !units.length) { endPlace(); return; }
      commandGuard(units, p.x, p.y); marker(p.x, p.y, '#5ee060'); Sound.ack(units[0].cls); endPlace();
      return;
    }
    if (p && p.rally) {
      const b = p.rally;
      if (p.x !== undefined && b.alive) { setRally(b, p.x, p.y); marker(p.x, p.y, '#5ee060'); Sound.ack('veh'); select([b]); }
      endPlace();
      return;
    }
    if (p && p.power) {
      if (p.x === undefined) return;
      if (p.power === 'assault') {
        if (commandAirAssault(G.teams[G.me], p.x, p.y)) { marker(p.x, p.y, '#5ee060'); Sound.ack('air'); }
        endPlace();
        return;
      }
      if (launchPower(G.teams[G.me], p.power, p.x, p.y)) { marker(p.x, p.y, '#ff4a3a'); Sound.ack('air'); endPlace(); }
      else { eva('Not available'); endPlace(); }
      return;
    }
    if (!p || p.cx === undefined) return;
    if (placeStructure(G.teams[G.me], p.type, p.cx, p.cy)) endPlace();
    else eva('Cannot deploy here');
  }
  function placeTap(w) {
    const p = G.place;
    if (p.wall) {
      const cx = Math.floor(w.x / CELL), cy = Math.floor(w.y / CELL);
      if (WALLS[p.wall].gate) {
        // A gate: the tap is its middle. Tapped on your own wall it lies along the wall, replacing those pieces; else
        // across the gap in a wall when there is one (or the way it fits). A second tap on the same cell turns it.
        // Four ways it can lie: west-east, north-south and the two diagonals (straight across the iso view).
        const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
        if (p.ax === cx && p.ay === cy) p.dir = ((p.dir | 0) + 1) % 4;
        else {
          const team = G.teams[G.me], blds = buildingsOf(team.id), W = (x, y) => inMap(x, y) && G.wall[idx(x, y)] > 0, fits = ([dx, dy]) => [-1, 0, 1].every((k) => inMap(cx + k * dx, cy + k * dy) && gateCellOk(team, idx(cx + k * dx, cy + k * dy), blds));
          const own = (x, y) => inMap(x, y) && ownPiece(team, idx(x, y));
          // Your own wall under the tap: the way it runs on from here; else a gap with wall two cells off either side.
          // (Wall on both sides first, so on a bend it lies along the wall, not off it into the open.)
          const first = (f) => { const i = DIRS.findIndex((d) => f(d, true)); return i >= 0 ? i : DIRS.findIndex((d) => f(d, false)); };
          const runs = first(([dx, dy], both) => (both ? own(cx - dx, cy - dy) && own(cx + dx, cy + dy) : own(cx - dx, cy - dy) || own(cx + dx, cy + dy)));
          const gap = first(([dx, dy], both) => (both ? W(cx - 2 * dx, cy - 2 * dy) && W(cx + 2 * dx, cy + 2 * dy) : W(cx - 2 * dx, cy - 2 * dy) || W(cx + 2 * dx, cy + 2 * dy)));
          p.dir = own(cx, cy) && runs >= 0 ? runs : gap >= 0 ? gap : Math.max(0, DIRS.findIndex(fits));
          p.ax = cx; p.ay = cy;
        }
        p.bx = p.ax + DIRS[p.dir][0]; p.by = p.ay + DIRS[p.dir][1];
      } else if (p.ax === undefined) { p.ax = p.bx = cx; p.ay = p.by = cy; } else { p.bx = cx; p.by = cy; }
      wallBar();
      return;
    }
    if (p.guard || p.rally) { ghostAt(w); confirmPlace(); return; }
    if (p.power) {
      if (!isTouch || (p.x !== undefined && Math.hypot(w.x - p.x, w.y - p.y) < 30 / cam.z)) { ghostAt(w); confirmPlace(); }
      else ghostAt(w);
      return;
    }
    const d = BUILD_DEFS[p.type];
    const cx = Math.floor(w.x / CELL), cy = Math.floor(w.y / CELL);
    // Touch: the first tap drops a ghost; tapping the ghost again builds it.
    if (!isTouch || (p.cx !== undefined && cx >= p.cx && cx < p.cx + d.w && cy >= p.cy && cy < p.cy + d.h)) {
      if (!isTouch) ghostAt(w);
      confirmPlace();
      return;
    }
    ghostAt(w);
  }
  ui.placeOk.addEventListener('click', confirmPlace);
  ui.placeCancel.addEventListener('click', endPlace);

  // ---------------------------------------------------------------------------
  // Pointer input on the battlefield
  // ---------------------------------------------------------------------------
  const pointers = new Map();
  let gesture = null, longPress = null;
  const keys = new Set();
  const PAN_SPEED = { slow: 700, normal: 875, fast: 1050 };
  const PAN_KEYS = new Set(['w', 'a', 's', 'd', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
  const panHeld = () => [...PAN_KEYS].some((k) => keys.has(k));
  let panFrom = 0, panT = 0;   // when the pan under way began (0: none), and when it last moved (performance.now)
  // One step of panning, each frame and once more as a pan key is let go: the time since the last step (or since the key
  // went down, if later), so the view moves exactly as long as the key is held, whatever the frame rate: a pan starts with
  // the press, stops with the release, and a tap after a slow frame does not leap. (Capped at 0.5 s: a stall.) The same on a
  // diagonal; screen pixels a second at every zoom. Not under the menu. Edge scrolling (PC test build) adds its direction.
  function panStep(now) {
    let px = 0, py = 0;
    if (G && !G.paused && ui.menu.hidden) {
      px = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
      py = (keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0);
      const ed = edgeDir(now);
      px = Math.max(-1, Math.min(1, px + ed[0])); py = Math.max(-1, Math.min(1, py + ed[1]));
    }
    if (px || py) {
      const from = Math.max(panT, panFrom || panT), t = Math.max(0, Math.min(0.5, (now - from) / 1000));
      const k = PAN_SPEED[panPref] * t / Math.hypot(px, py) / cam.z;
      cam.x += px * k; cam.y += py * k;
      if (!panFrom) panFrom = now;
    } else panFrom = 0;
    panT = Math.max(panT, now);
  }
  // Edge scrolling (PC test build, Options "Edge scroll", rh-edge-scroll, on by default there): the pointer within EDGE_PX of
  // the battlefield's visible edge (the screen's edge, or the top strip's and the sidebar's) pans that way at PAN_SPEED.
  // Next to the HUD (top strip, sidebar) it waits EDGE_WAIT ms first, so crossing over to a build icon does not pan.
  // Off with the menu open, the window in the background or the pointer off the battlefield, and while a button is held.
  const EDGE_PX = 10, EDGE_WAIT = 150;
  let edgeOn = true, winFocus = document.hasFocus(), edgeSince = 0, edgeWas = '';
  try { edgeOn = localStorage.getItem('rh-edge-scroll') !== '0'; } catch (_) {}
  window.addEventListener('focus', () => { winFocus = true; });
  window.addEventListener('blur', () => { winFocus = false; });
  function fieldRect() {
    const r = canvas.getBoundingClientRect(), top = $('topstrip'), side = $('sidebar');
    let x0 = 0, y0 = 0, x1 = r.width, y1 = r.height, hudL = false, hudT = false, hudR = false;
    if (top && !top.hidden) { const b = top.getBoundingClientRect(); if (b.height && b.bottom > r.top) { y0 = Math.max(y0, b.bottom - r.top); hudT = true; } }
    if (side && !side.hidden) { const b = side.getBoundingClientRect(); if (b.width && b.left < r.right && b.left > r.left + r.width / 2) { x1 = Math.min(x1, b.left - r.left); hudR = true; } }
    return { x0, y0, x1, y1, hudL, hudT, hudR };
  }
  function edgeDir(now) {
    if (!PC_PROTO || isTouch || !edgeOn || !hover.in || !winFocus || document.hidden || gesture || !G) { edgeWas = ''; return [0, 0]; }
    const f = fieldRect(), x = hover.x, y = hover.y;
    if (x < f.x0 || x > f.x1 || y < f.y0 || y > f.y1) { edgeWas = ''; return [0, 0]; }
    const dx = x <= f.x0 + EDGE_PX ? -1 : x >= f.x1 - EDGE_PX ? 1 : 0, dy = y <= f.y0 + EDGE_PX ? -1 : y >= f.y1 - EDGE_PX ? 1 : 0;
    const sig = dx + ',' + dy;
    if (sig !== edgeWas) { edgeWas = sig; edgeSince = now; }
    if (!dx && !dy) return [0, 0];
    const byHud = (dx > 0 && f.hudR) || (dx < 0 && f.hudL) || (dy < 0 && f.hudT);
    if (byHud && now - edgeSince < EDGE_WAIT) return [0, 0];
    return [dx, dy];
  }
  let panPref = 'normal';
  try { const v = localStorage.getItem('rh-pan-speed'); if (PAN_SPEED[v]) panPref = v; } catch (_) {}
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  // A finger whose lift the page never hears about (an alert or notification, a swipe from the
  // screen edge, the app sent to the background) would stay "down" for good: every later drag
  // became a pinch with it, and taps never landed, until the app was restarted.
  const resetPointers = () => { pointers.clear(); gesture = null; clearTimeout(longPress); };
  window.addEventListener('blur', resetPointers);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetPointers(); });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    // The first finger of a new touch: nothing else can be down, so anything still held is stale.
    if (e.isPrimary) resetPointers();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (e.pointerType === 'mouse') {
      if (e.button === 2) { if (G && G.place) endPlace(); else if (G) select([]); return; }
      if (e.button === 1) { gesture = { type: 'pan', id: e.pointerId, sx: p.x, sy: p.y, moved: true }; return; }
      gesture = { type: 'maybeBox', id: e.pointerId, sx: p.x, sy: p.y, ex: p.x, ey: p.y, moved: false, shift: e.shiftKey, alt: e.altKey };
      return;
    }
    if (pointers.size === 2) {
      clearTimeout(longPress);
      const [a, b] = [...pointers.values()];
      gesture = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: cam.z, anchor: { x: cam.x + (a.x + b.x) / 2 / cam.z, y: cam.y + (a.y + b.y) / 2 / cam.z } };   // (on the view plane)
      return;
    }
    if (pointers.size > 2) return;
    gesture = { type: boxMode ? 'box' : 'touch', id: e.pointerId, sx: p.x, sy: p.y, ex: p.x, ey: p.y, moved: false };
    if (!boxMode) longPress = setTimeout(() => { if (gesture && gesture.type === 'touch' && !gesture.moved) { gesture.type = 'box'; gesture.held = true; } }, 450);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    if (e.pointerType === 'mouse') { hover.in = true; hover.x = p.x; hover.y = p.y; hover.shift = e.shiftKey; hover.alt = e.altKey; }
    if (e.pointerType === 'mouse' && G && G.place) ghostAt(s2w(p.x, p.y));
    const prev = pointers.get(e.pointerId);
    if (!prev || !gesture) return;
    const dx = p.x - prev.x, dy = p.y - prev.y;
    prev.x = p.x; prev.y = p.y;
    if (gesture.type === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      cam.z = snapZ(gesture.z0 * Math.hypot(a.x - b.x, a.y - b.y) / gesture.d0);
      cam.x = gesture.anchor.x - (a.x + b.x) / 2 / cam.z;
      cam.y = gesture.anchor.y - (a.y + b.y) / 2 / cam.z;
      clampCam();
      return;
    }
    if (e.pointerId !== gesture.id) return;
    if (Math.hypot(p.x - gesture.sx, p.y - gesture.sy) > 9) gesture.moved = true;
    gesture.ex = p.x; gesture.ey = p.y;
    if (gesture.type === 'touch' && gesture.moved) { clearTimeout(longPress); gesture.type = 'pan'; }
    if (gesture.type === 'maybeBox' && gesture.moved) gesture.type = 'box';
    if (gesture.type === 'pan') { cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(); }
  });
  function endPointer(e, cancelled) {
    pointers.delete(e.pointerId);
    if (!gesture) return;
    if (gesture.type === 'pinch' || gesture.type === 'dead') { gesture = pointers.size ? { type: 'dead' } : null; return; }
    if (e.pointerId !== gesture.id) return;
    clearTimeout(longPress);
    const g = gesture;
    gesture = null;
    if (cancelled || !G) return;
    if (g.type === 'box' && g.moved) boxSelect(g.sx, g.sy, g.ex, g.ey, g.shift);
    else if (!g.moved) tap(g.sx, g.sy, g.shift, g.alt);
  }
  canvas.addEventListener('pointerup', (e) => endPointer(e, false));
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover.in = false; });
  canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e), w = { x: cam.x + p.x / cam.z, y: cam.y + p.y / cam.z };   // (on the view plane)
    cam.z = snapZ(cam.z + Math.sign(-e.deltaY) * wheelStep(cam.z));
    cam.x = w.x - p.x / cam.z; cam.y = w.y - p.y / cam.z;
    clampCam();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (!G || (e.target.closest && e.target.closest('input, textarea'))) return;   // typing a name, not commanding
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (PAN_KEYS.has(k) && !keys.has(k) && !panHeld()) panFrom = performance.now();   // (a pan starts now, not a frame back)
    keys.add(k);
    if (k === 'Escape') { if (Chat.armed) Chat.disarm(); else if (G.place) endPlace(); else select([]); }
    if (k === 'h') { const cy = G.entities.find((b) => b.team === G.me && b.type === 'cy') || buildingsOf(G.me)[0]; if (cy) centerOn(cy.x, cy.y); }
    if (k === 'p' || k === ' ') { e.preventDefault(); togglePause(); }
    if (PC_PROTO && k === 'F6') { e.preventDefault(); const o = ['slow', 'normal', 'fast']; panPref = o[(o.indexOf(panPref) + 1) % 3]; try { localStorage.setItem('rh-pan-speed', panPref); } catch (_) {} }
    if (PC_PROTO && k === 'F9') { e.preventDefault(); testFight(); }
  });
  // PC test build only: F9 starts a busy fight at the middle of the screen (two armies of 20, both sides attack-moving
  // through each other), to try the scroll speeds and markers under load. A readout shows the speed, zoom and frame rate.
  function testFight() {
    if (!G || G.over || Net.role) return;
    const c = s2w(W / 2, H / 2), foe = G.teams.find((t) => t.id !== G.me && hostile(t.id, G.me));
    if (!foe) return;
    const army = (team, sx) => {
      const out = [], kinds = team.faction === 'soviet' ? ['htank', 'htank', 'v2rl', 'rifle', 'rifle', 'flamer', 'rocket'] : ['mtank', 'mtank', 'arty', 'rifle', 'rifle', 'grenadier', 'rocket'];
      for (let i = 0; i < 20; i++) out.push(addUnit(kinds[i % kinds.length], team, c.x + sx * (70 + (i % 4) * 14), c.y - 60 + Math.floor(i / 4) * 26));
      return out;
    };
    const a = army(G.teams[G.me], -1), b = army(foe, 1);
    commandAttackMove(a, c.x + 160, c.y); commandAttackMove(b, c.x - 160, c.y);
    eva('Test fight');
  }
  let probeEl = null, probeT = 0, probeN = 0;
  function pcProbe(now) {
    if (!PC_PROTO || isTouch) return;
    if (!probeEl) { probeEl = document.createElement('div'); probeEl.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;pointer-events:none;font:12px/1.3 monospace;color:#ffe9b0;background:rgba(0,0,0,0.6);padding:3px 6px;border-radius:3px'; document.body.append(probeEl); }
    probeN++;
    if (now - probeT < 500) return;
    probeEl.textContent = `PC test · Scroll ${panPref} (${PAN_SPEED[panPref]} px/s, F6) · edge ${edgeOn ? 'on' : 'off'} · zoom ${cam.z.toFixed(2)} · ${Math.round(probeN * 1000 / (now - probeT))} fps · F9 test fight`;
    probeT = now; probeN = 0;
  }
  window.addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (G && PAN_KEYS.has(k) && keys.has(k)) { panStep(performance.now()); clampCam(); }   // (the last stretch, up to the release)
    keys.delete(k);
  });
  window.addEventListener('blur', () => keys.clear());

  let radarDrag = false;
  function radarJump(e) {
    if (!radarOn()) return;
    const r = radar.getBoundingClientRect();
    centerOn((e.clientX - r.left) / r.width * WORLD, (e.clientY - r.top) / r.height * WORLD);
  }
  radar.addEventListener('pointerdown', (e) => {
    if (G && radarOn() && (Chat.armed || (e.altKey && Chat.canPing))) {   // a ping on the radar (chat.js)
      e.preventDefault(); const r = radar.getBoundingClientRect();
      Chat.ping((e.clientX - r.left) / r.width * WORLD, (e.clientY - r.top) / r.height * WORLD); return;
    }
    e.preventDefault(); radarDrag = true; try { radar.setPointerCapture(e.pointerId); } catch (_) {} radarJump(e); });
  radar.addEventListener('pointermove', (e) => { if (radarDrag) radarJump(e); });
  radar.addEventListener('pointerup', () => { radarDrag = false; });
  radar.addEventListener('pointercancel', () => { radarDrag = false; });

  // One-tap squads (touch screens, #squadBar): every unit of yours in the class, wherever it is on the map. Local
  // selection only: orders then go through tap / the selection bar as usual (online: the normal command path).
  // inf: all infantry; veh: combat ground vehicles (no Ore Trucks, Outposts, MCVs or ships); air: aircraft you
  // command (no scripted planes such as the spy plane or air strikes, no jets flying off to reserve).
  const SQUADS = ['inf', 'veh', 'air'];
  const squadOf = (u) => {
    if (u.def.scripted || u.inHouse || u.chute) return null;   // (garrisons are picked from their house, paratroopers once down)
    if (u.cls === 'inf') return 'inf';
    if (u.cls === 'veh') return !u.def.naval && !u.def.harvester && !u.def.deploys && (u.def.weapon || u.def.weapon2) ? 'veh' : null;
    if (u.cls === 'air') return u.leaving ? null : 'air';
    return null;
  };
  const touchUi = () => document.body.classList.contains('touch');
  const squadUnits = (k) => unitsOf(G.me).filter((u) => squadOf(u) === k);
  const squadEls = new Map([...document.querySelectorAll('#squadBar [data-squad]')].map((b) => [b.dataset.squad, { b, n: b.querySelector('b'), was: '' }]));
  function updateSquads() {
    if (!G || !touchUi()) return;
    const lists = { inf: [], veh: [], air: [] };
    if (!G.spectate && G.teams[G.me] && !G.teams[G.me].out) for (const u of unitsOf(G.me)) { const k = squadOf(u); if (k) lists[k].push(u); }
    const sel = G.selection.filter((e) => e.alive);
    for (const k of SQUADS) {
      const l = lists[k], el = squadEls.get(k);
      const on = l.length > 0 && sel.length === l.length && sel.every((e) => squadOf(e) === k && e.team === G.me);
      const sig = l.length + (on ? '*' : '');
      if (sig === el.was) continue;
      el.was = sig; el.n.textContent = '×' + l.length;
      el.b.disabled = !l.length; el.b.setAttribute('aria-pressed', String(on));
    }
  }
  document.getElementById('squadBar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-squad]');
    if (!b || !G || G.over || G.spectate || G.place) return;
    const list = squadUnits(b.dataset.squad);
    if (!list.length) return;
    aimSpan = null; aimDrop = null; setAimMove(false);   // (a pending attack-ground or attack-move tap is for the old selection)
    select(list);
    Sound.play('click');
    updateSelbar(); updateSquads();   // the command panel and the highlight at once, not at the next HUD tick
  });

  // Fold the build console (portrait, touch screens): the radar and build strips slide away, leaving the command and
  // squad rows, for more battlefield. Kept on the device; a structure ready to place opens it again.
  const foldBtn = document.getElementById('foldBtn');
  function setFold(on, boot) {
    on = !!on;
    document.body.classList.toggle('fold', on);
    foldBtn.setAttribute('aria-expanded', String(!on));
    foldBtn.setAttribute('aria-label', on ? 'Show the build console' : 'Hide the build console');
    foldBtn.firstElementChild.textContent = on ? '▴' : '▾';
    if (boot) return;   // (at startup: the first layout() comes later)
    try { localStorage.setItem('rh-fold', on ? '1' : '0'); } catch (_) {}
    layout();
  }
  foldBtn.addEventListener('click', () => { setFold(!document.body.classList.contains('fold')); Sound.play('click'); });
  try { if (localStorage.getItem('rh-fold') === '1') setFold(true, true); } catch (_) {}
  let buildReadyWas = false;

  ui.boxBtn.addEventListener('click', () => {
    boxMode = !boxMode;
    ui.boxBtn.setAttribute('aria-pressed', String(boxMode));
    eva(boxMode ? 'Drag to select units' : 'Drag to scroll');
  });

  // ---------------------------------------------------------------------------
  // Sidebar
  // ---------------------------------------------------------------------------
  // Left column builds structures, right column builds units, as on the classic sidebar.
  let cameoSig = { L: '', R: '' };
  const cameoEls = new Map();
  const UNIT_ORDER = ['infantry', 'vehicle', 'heli', 'jet', 'naval'];
  function stripTypes(team, side) {
    if (side === 'L') {
      const powers = (hasBuilt(team, 'airfield') ? Object.keys(POWERS).filter((k) => hasPower(team, k)).map((k) => 'pw:' + k) : [])   // (Close Air Support once researched)
        .concat(unitsOf(team.id).some((u) => u.def.lift) ? ['as:assault'] : []);   // Air Assault: once the side has a transport helicopter
      // (a queued structure stays on the list after a building it needs is lost, so it can be placed or cancelled)
      const q = team.queues.structure, qd = team.queues.defense;
      return powers.concat(Object.keys(BUILD_DEFS).filter((k) => available(team, k) || (q && q.type === k) || (qd && qd.type === k)), Object.keys(WALLS).filter((k) => wallAvailable(team, k)).map((k) => 'wl:' + k));
    }
    // (so do queued units whose producer is lost: they wait, and can be cancelled)
    const queued = new Set(UNIT_ORDER.flatMap((c) => (team.queues[c] || []).map((i) => i.type)));
    return Object.keys(UNIT_DEFS).filter((k) => available(team, k) || queued.has(k))
      .sort((a, b) => UNIT_ORDER.indexOf(UNIT_DEFS[a].cat) - UNIT_ORDER.indexOf(UNIT_DEFS[b].cat));
  }

  function rebuildStrip(team, side, types) {
    const strip = side === 'L' ? ui.stripL : ui.stripR;
    for (const b of strip.querySelectorAll('.cameo')) cameoEls.delete(b.dataset.type);
    strip.innerHTML = '';
    if (!types.length) {
      const msg = document.createElement('p');
      msg.className = 'empty';
      msg.textContent = side === 'L' ? 'Construction Yard lost' : 'Build a Barracks or War Factory';
      strip.appendChild(msg);
      return;
    }
    for (const type of types) {
      const as = type.startsWith('as:'), pw = type.startsWith('pw:') || as, wl = type.startsWith('wl:'), d = as ? ASSAULT : pw ? POWERS[type.slice(3)] : wl ? WALLS[type.slice(3)] : defOf(type);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'cameo'; btn.dataset.type = type;
      btn.title = pw ? d.name : `${d.name}: $${d.cost}`;
      btn.innerHTML = `<img alt="" src="${cameoURL(type, team.faction, team.variant)}"><span class="nm">${d.name}</span><span class="cost">${pw ? '' : '$' + d.cost}</span><span class="clock"></span><span class="st"></span><span class="ct"></span>`;
      strip.appendChild(btn);
      cameoEls.set(type, { btn, clock: btn.querySelector('.clock'), st: btn.querySelector('.st'), ct: btn.querySelector('.ct') });
    }
  }
  for (const b of document.querySelectorAll('.sb-arrows [data-scroll]')) {
    b.addEventListener('click', () => {
      const strip = b.dataset.scroll === 'L' ? ui.stripL : ui.stripR, cam = strip.querySelector('.cameo');
      strip.scrollBy({ top: (+b.dataset.dir) * ((cam ? cam.offsetHeight : 48) + 3) * 2, behavior: 'smooth' });
    });
  }
  function cameoAction(type) {
    if (!G || G.over) return;
    Sound.play('click');
    const team = G.teams[G.me];
    if (type.startsWith('as:')) {
      if (G.place && G.place.power === 'assault') { endPlace(); return; }
      const plan = assaultPlan(team);
      if (typeof plan === 'string') evaCalm(plan === 'heli' ? 'No transport available' : `Air Assault needs ${ASSAULT_MIN} idle infantry by a Barracks`, 4);
      else beginTarget('assault');
      return;
    }
    if (type.startsWith('pw:')) {
      const key = type.slice(3);
      if (powerReady(team, key)) beginTarget(key); else eva('Not available');
      return;
    }
    if (type.startsWith('wl:')) {   // walls and gates: straight to laying a line, paid for by the piece
      const kind = type.slice(3);
      if (G.place && G.place.wall === kind) endPlace(); else if (wallAvailable(team, kind)) beginWall(kind); else eva('Not available');
      return;
    }
    // Training / Building is said when a queue starts, not for every unit added to it.
    const cat = catOf(type), wasBusy = isBuildCat(cat) ? !!team.queues[cat] : team.queues[cat].length > 0;
    const res = startProduction(team, type);
    if (res === 'place') beginPlace(type);
    else if (res === 'busy') evaCalm('Unable to comply. Building in progress', 4);
    else if (res === 'busy-same') evaCalm('Building', 6);
    else if (res === 'full') evaCalm('Queue is full', 4);
    else if (res === 'limit') evaCalm(`No more than ${UNIT_DEFS[type].max} ${UNIT_DEFS[type].name}s at a time`, 4);
    else if (res === 'pads-full') evaCalm(UNIT_DEFS[type].producer === 'helipad' ? 'Helicopter Base full. Build another base' : 'Airfield full. Build another Airfield', 4);
    else if (res) eva(res);
    else if (!wasBusy) evaCalm(cat === 'infantry' ? 'Training' : 'Building', 6);
  }
  function cameoCancel(type) {
    if (!G) return;
    const team = G.teams[G.me];
    if (type.startsWith('as:')) { if (G.place && G.place.power === 'assault') endPlace(); return; }
    if (type.startsWith('pw:')) { if (G.place && G.place.power === type.slice(3)) endPlace(); return; }
    if (type.startsWith('wl:')) { if (G.place && G.place.wall === type.slice(3)) endPlace(); return; }
    if (G.place && G.place.type === type) endPlace();
    if (cancelProduction(team, type)) eva('Cancelled');
  }
  // Tap builds; press and hold (or right click) cancels, like the classic sidebar.
  let holdTimer = null, held = false;
  ui.strips.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.cameo');
    if (!b) return;
    held = false;
    if (e.button === 2) return;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { held = true; cameoCancel(b.dataset.type); }, 550);
  });
  const clearHold = () => clearTimeout(holdTimer);
  ui.strips.addEventListener('pointerup', clearHold);
  ui.strips.addEventListener('pointercancel', clearHold);
  ui.strips.addEventListener('pointerleave', clearHold);
  ui.strips.addEventListener('click', (e) => {
    const b = e.target.closest('.cameo');
    if (!b || held) { held = false; return; }
    cameoAction(b.dataset.type);
  });
  ui.strips.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.cameo');
    e.preventDefault();
    if (b) cameoCancel(b.dataset.type);
  });

  ui.autoBtn.addEventListener('click', () => {
    if (!G) return;
    const team = G.teams[G.me];
    if (aimMove) { setAimMove(false); evaCalm('Attack move cancelled', 3); return; }   // waiting for the spot: a second press calls it off
    // On with one enemy side: a press turns it off. Otherwise a picker: Auto Attack (whom to attack, in a team game
    // with more than one enemy side) or a one-off Attack move.
    if (team.auto && G.teams.filter((t) => hostile(team.id, t.id)).length === 1) {
      setAuto(team, false); ui.autoBtn.setAttribute('aria-pressed', 'false'); eva('Auto attack off. New units guard the base'); return;
    }
    autoPicker(team);
  });
  // The Auto Attack picker (team games): each enemy side by colour and name, only those whose base this
  // side has found (scouted) can be picked; "Nearest" leaves the choice to the units, as before.
  const sideColour = (t) => FACTIONS[t.faction][t.variant === 2 ? 'alt2' : t.variant ? 'alt' : 'pal'].main;
  const COLOUR_NAMES = { allies: ['blue', 'green', 'teal'], soviets: ['red', 'amber', 'purple'] };
  const sideLabel = (t) => `${t.name || (t.isAI ? 'Computer' : 'Commander')} · ${FACTIONS[t.faction].name} (${COLOUR_NAMES[t.faction][t.variant | 0]})`;
  const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let pickerEl = null, aimWas = '';
  function autoPicker(team) {
    if (!pickerEl) {
      pickerEl = document.createElement('div'); pickerEl.id = 'autoPick'; pickerEl.className = 'nw-wrap';
      pickerEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-pick]');
        if (!b) { if (!ev.target.closest('.nw-card')) pickerEl.hidden = true; return; }
        if (b.disabled) return;
        pickerEl.hidden = true;
        if (!G || G.over) return;
        const me = G.teams[G.me], v = b.dataset.pick;
        if (v === 'amove') { setAimMove(true); evaCalm('Tap the map: every unit attack-moves there', 5); return; }
        if (v === 'off') { setAuto(me, false); eva('Auto attack off. New units guard the base'); }
        else if (v === 'near') { setAuto(me, true, null); eva('Auto attack on'); }
        else if (v !== 'cancel') { const t = G.teams[+v]; setAuto(me, true, t.id); eva(`Auto attack on: ${sideLabel(t)}`); }
        ui.autoBtn.setAttribute('aria-pressed', String(!!me.auto));
      });
      document.body.append(pickerEl);
    }
    const foes = G.teams.filter((t) => hostile(team.id, t.id));
    const cur = team.auto ? (team.focusSide == null ? 'near' : String(team.focusSide)) : null;
    const row = (t) => {
      const out = t.out || !inTheFight(t.id), known = !out && enemyBaseKnown(team.id, t.id);
      const note = out ? 'Defeated' : known ? '' : 'Not scouted';
      return `<button type="button" class="pf-btn ap-row${cur === String(t.id) ? ' on' : ''}" data-pick="${t.id}"${known ? '' : ' disabled'}>`
        + `<i style="background:${sideColour(t)}"></i>${esc(sideLabel(t))}${note ? `<small>${note}</small>` : ''}</button>`;
    };
    const any = enemyBaseKnown(team.id), one = foes.length === 1;
    pickerEl.innerHTML = '<div class="nw-card" role="dialog" aria-label="Auto attack"><p class="nw-title">Attack</p>'
      + `<p class="nw-sub">${one ? 'Auto attack keeps sending units; Attack move sends them all once.' : any ? 'Choose the enemy to attack.' : 'No enemy base located yet: scout first.'}</p><div class="ap-list">`
      + (one ? '' : foes.map(row).join(''))
      + `<button type="button" class="pf-btn ap-row${cur === 'near' ? ' on' : ''}" data-pick="near"${any ? '' : ' disabled'}><i class="ap-any"></i>${one ? 'Auto attack' : 'Nearest enemy'}${any ? '' : '<small>Not scouted</small>'}</button>`
      + '<button type="button" class="pf-btn ap-row" data-pick="amove"><i class="ap-move"></i>Attack move<small>Tap a spot, once</small></button>'
      + (team.auto ? '<button type="button" class="pf-btn ap-row" data-pick="off">Auto attack off</button>' : '')
      + '<button type="button" class="pf-btn ap-row ap-cancel" data-pick="cancel">Cancel</button></div></div>';
    pickerEl.hidden = false;
  }
  ui.allyBtn.addEventListener('click', () => {
    if (!G) return;
    const team = G.teams[G.me], allies = G.teams.filter((o) => o !== team && o.ally === team.ally && !o.out);
    if (!team.assist && !allies.length) { evaCalm('No ally to help', 4); return; }
    // More than one ally (3 v 3 and larger maps): a picker says which one to defend.
    if (allies.length > 1) { allyPicker(team, allies); return; }
    setAssist(team, !team.assist, allies[0] && allies[0].id);
    ui.allyBtn.setAttribute('aria-pressed', String(!!team.assist));
    ui.autoBtn.setAttribute('aria-pressed', String(!!team.auto));
    eva(team.assist ? 'Defending our ally' : 'Ally support off. Units stay and defend');
  });
  // The Ally picker: each ally still in the fight by colour and name; the one being defended is marked.
  let allyPickEl = null;
  function allyPicker(team, allies) {
    if (!allyPickEl) {
      allyPickEl = document.createElement('div'); allyPickEl.id = 'allyPick'; allyPickEl.className = 'nw-wrap';
      allyPickEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-pick]');
        if (!b) { if (!ev.target.closest('.nw-card')) allyPickEl.hidden = true; return; }
        allyPickEl.hidden = true;
        if (!G || G.over) return;
        const me = G.teams[G.me], v = b.dataset.pick;
        if (v === 'off') { setAssist(me, false); eva('Ally support off. Units stay and defend'); }
        else if (v !== 'cancel') { const t = G.teams[+v]; setAssist(me, true, t.id); eva(`Defending ${sideLabel(t)}`); }
        ui.allyBtn.setAttribute('aria-pressed', String(!!me.assist));
        ui.autoBtn.setAttribute('aria-pressed', String(!!me.auto));
      });
      document.body.append(allyPickEl);
    }
    const cur = team.assist ? assistAlly(team) : null;
    const row = (t) => `<button type="button" class="pf-btn ap-row${cur === t ? ' on' : ''}" data-pick="${t.id}"><i style="background:${sideColour(t)}"></i>${esc(sideLabel(t))}</button>`;
    allyPickEl.innerHTML = '<div class="nw-card" role="dialog" aria-label="Defend ally"><p class="nw-title">Defend ally</p>'
      + '<p class="nw-sub">Choose the ally to send your units to.</p><div class="ap-list">'
      + allies.map(row).join('')
      + (team.assist ? '<button type="button" class="pf-btn ap-row" data-pick="off">Ally support off</button>' : '')
      + '<button type="button" class="pf-btn ap-row ap-cancel" data-pick="cancel">Cancel</button></div></div>';
    allyPickEl.hidden = false;
  }
  // GIVE: a card with each ally still in the fight and the amounts to send (`sendCredits`). The
  // battle keeps running behind it; amounts this side cannot afford are greyed out.
  let giveEl = null;
  const giveAllies = () => { const me = G.teams[G.me]; return G.teams.filter((o) => o !== me && o.ally === me.ally && !o.out); };
  function giveFill() {
    const me = G.teams[G.me], have = Math.floor(me.credits);
    const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    giveEl.querySelector('.gv-list').innerHTML = giveAllies().map((o) => `<p class="gv-name"><i style="background:${sideColour(o)}"></i>${esc(sideLabel(o))}</p><div class="gv-row">`
      + GIVE_AMOUNTS.map((n) => `<button type="button" class="pf-btn" data-to="${o.id}" data-n="${n}"${have < n ? ' disabled' : ''}>${n}</button>`).join('')
      + `<input class="gv-in" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="7" autocomplete="off" placeholder="Other amount" aria-label="Other amount" data-in="${o.id}">`
      + `<button type="button" class="pf-btn" data-send="${o.id}">Send</button></div>`).join('');
  }
  // A typed amount: whole credits; more than this side has sends all it has (`sendCredits`).
  function giveTyped(to) {
    const inp = giveEl.querySelector(`[data-in="${to}"]`), n = /^\d+$/.test(inp.value.trim()) ? +inp.value.trim() : 0;
    if (!(n > 0)) { inp.classList.add('bad'); inp.focus(); return false; }
    sendCredits(G.teams[G.me], +to, n);
    return true;
  }
  // The Tech Center's upgrades (UPGRADES in data.js): a card listing this faction's, with Research / Cancel. One at a time per side.
  let upEl = null, upSig = '';
  function upFill() {
    const me = G.teams[G.me], r = me.research, ids = Object.keys(UPGRADES).filter((k) => UPGRADES[k].factions.includes(me.faction));
    const html = ids.map((k) => {
      const u = UPGRADES[k], done = hasUpgrade(me, k), busy = r && r.id === k, desc = typeof u.desc === 'string' ? u.desc : u.desc[me.faction];
      // Still locked: the tier before it, or the building it needs (Close Air Support needs an Airfield).
      const lock = !done && !busy && (u.needs && !hasUpgrade(me, u.needs) ? `Needs ${UPGRADES[u.needs].name}` : u.req && !hasBuilt(me, u.req) ? `Needs an ${BUILD_DEFS[u.req].name}` : '');
      const btn = done ? '<span class="up-done">Researched ✓</span>'
        : busy ? `<span class="up-pct">${Math.floor(r.progress * 100)}%${r.stalled ? ' · on hold' : ''}</span><button type="button" class="pf-btn" data-cancel="${k}">Cancel</button>`
        : lock ? `<span class="up-pct">${lock}</span>`
        : `<button type="button" class="pf-btn" data-up="${k}"${r ? ' disabled' : ''}>${u.unlocks ? UNIT_DEFS[u.unlocks].name : u.name} · $${u.cost} · ${u.time} s</button>`;
      return `<div class="up-item"><p class="up-name">${u.name}</p><p class="up-desc">${desc}</p><div class="up-row">${btn}</div></div>`;
    }).join('') || '<p class="up-desc">No upgrades for this side yet.</p>';
    if (html !== upSig) { upSig = html; upEl.querySelector('.up-list').innerHTML = html; }
  }
  function openUpgrades() {
    if (!G || G.over) return;
    if (!upEl) {
      upEl = document.createElement('div'); upEl.id = 'upgrades'; upEl.className = 'nw-wrap';
      upEl.innerHTML = '<div class="nw-card" role="dialog" aria-label="Upgrades"><p class="nw-title">Tech Center upgrades</p><div class="up-list"></div>'
        + '<button type="button" class="pf-btn" data-b="close">Close</button></div>';
      upEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (ev.target !== upEl && !b) return;
        const me = G && G.teams[G.me];
        if (b && b.dataset.up && me && !G.over) {
          const err = startResearch(me, b.dataset.up);
          if (err === 'busy') evaCalm('Unable to comply. Building in progress', 3); else if (err === 'Not available') evaCalm('Not available', 3); else if (!err) eva('Building');
          upFill(); return;
        }
        if (b && b.dataset.cancel && me) { cancelResearch(me, b.dataset.cancel); eva('Cancelled'); upFill(); return; }
        upEl.hidden = true;
      });
      document.body.append(upEl);
    }
    upSig = '';
    upFill();
    upEl.hidden = false;
  }
  ui.giveBtn.addEventListener('click', () => {
    if (!G || G.over) return;
    if (G.teams[G.me].out || !giveAllies().length) { evaCalm('No ally to give to', 4); return; }
    if (!giveEl) {
      giveEl = document.createElement('div'); giveEl.id = 'give'; giveEl.className = 'nw-wrap';
      giveEl.innerHTML = '<div class="nw-card" role="dialog" aria-label="Give credits"><p class="nw-title">Give credits</p><div class="gv-list"></div>'
        + '<button type="button" class="pf-btn" data-b="close">Close</button></div>';
      giveEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (ev.target !== giveEl && !b) return;                 // a tap on the card itself
        if (b && b.dataset.send && G && !G.over && !giveTyped(b.dataset.send)) return;   // nothing typed: stay open
        if (b && b.dataset.to && G && !G.over) sendCredits(G.teams[G.me], +b.dataset.to, +b.dataset.n);
        giveEl.hidden = true;
      });
      giveEl.addEventListener('input', (ev) => ev.target.classList.remove('bad'));
      giveEl.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' || !ev.target.dataset.in || !G || G.over) return;
        ev.preventDefault();
        if (giveTyped(ev.target.dataset.in)) giveEl.hidden = true;
      });
      document.body.append(giveEl);
    }
    giveFill();
    giveEl.hidden = false;
  });
  ui.returnBtn.addEventListener('click', () => {
    if (!G) return;
    const team = G.teams[G.me];
    recallAlly(team);
    ui.allyBtn.setAttribute('aria-pressed', 'false');
    ui.autoBtn.setAttribute('aria-pressed', 'false');
    eva('Returning to base');
  });
  ui.menuBtn.addEventListener('click', togglePause);

  // Battle time as m:ss, or h:mm:ss past an hour. G.t stops while paused or held and is sent to online guests.
  function battleClock(t) {
    const s = Math.max(0, Math.floor(t || 0)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }
  let hudT = 0, lastCredits = null;
  function updateSidebar(dt) {
    hudT -= dt;
    if (hudT > 0 || !G) return;
    hudT = 0.1;
    const team = G.teams[G.me];
    const shown = Math.max(0, Math.floor(team.shown));
    ui.credits.textContent = String(shown);
    const clock = battleClock(G.t);
    if (ui.clock.textContent !== clock) ui.clock.textContent = clock;
    // Tick while the counter rolls, like the classic sidebar.
    if (lastCredits !== null && shown !== lastCredits && !G.paused) Sound.play(shown > lastCredits ? 'cashUp' : 'cashDown');
    lastCredits = shown;
    const autoLabel = team.auto ? `AUTO ${Math.min(team.waiting || 0, GROUP_SIZE)}/${GROUP_SIZE}` : 'AUTO OFF';
    if (ui.autoLabel.textContent !== autoLabel) ui.autoLabel.textContent = autoLabel;
    if (giveEl && !giveEl.hidden && (G.over || team.out)) giveEl.hidden = true;
    if (upEl && !upEl.hidden) { if (G.over || team.out || !hasBuilt(team, 'tech')) upEl.hidden = true; else upFill(); }
    if (ui.allyBtn.getAttribute('aria-pressed') !== String(!!team.assist)) ui.allyBtn.setAttribute('aria-pressed', String(!!team.assist));
    if (ui.autoBtn.getAttribute('aria-pressed') !== String(!!team.auto)) ui.autoBtn.setAttribute('aria-pressed', String(!!team.auto));
    // The picked enemy's colour along the button's edge.
    const aimT = team.auto ? chosenFoe(team) : null, aimC = aimT ? sideColour(aimT) : '';
    if (aimC !== aimWas) { aimWas = aimC; ui.autoBtn.style.setProperty('--aim', aimC || 'transparent'); ui.autoBtn.classList.toggle('aimed', !!aimC); }
    // Vertical power bar: green fill is output, the red tick is demand.
    const { prod, use } = team.power;
    const top = Math.max(100, prod, use) * 1.15;
    ui.powerBar.style.setProperty('--p', prod / top);
    ui.powerBar.style.setProperty('--d', use / top);
    ui.powerBar.title = `Power ${use} used of ${prod}`;
    ui.powerBar.dataset.state = team.low ? 'low' : use > prod * 0.85 ? 'warn' : 'ok';

    for (const side of ['L', 'R']) {
      const types = stripTypes(team, side), sig = types.join();
      if (sig !== cameoSig[side]) { cameoSig[side] = sig; rebuildStrip(team, side, types); }
    }
    let buildReady = false;
    for (const [type, el] of cameoEls) {
      let p = 0, st = '', count = 0, dim = false;
      const cat = type.startsWith('as:') ? 'assault' : type.startsWith('pw:') ? 'power' : type.startsWith('wl:') ? 'wall' : catOf(type);
      if (cat === 'assault') {
        const ready = typeof assaultPlan(team) !== 'string';
        st = G.place && G.place.power === 'assault' ? 'READY' : ready ? 'READY' : '';
        dim = !ready;
      } else if (cat === 'power') {
        const key = type.slice(3);
        const pen = (team.powerPen && team.powerPen[key]) || 0;   // (Close Air Support shot down: the bar over the longer charge)
        p = Math.max(0, ((team.powers[key] || 0) + pen) / (POWERS[key].charge + pen));
        st = p >= 1 ? 'READY' : '';
      } else if (cat === 'wall') {
        st = G.place && G.place.wall === type.slice(3) ? 'READY' : '';
      } else if (isBuildCat(cat)) {
        const sq = team.queues[cat];
        if (sq && sq.type === type) { p = sq.progress; if (sq.ready) { warmBuild(type, team.faction); buildReady = true; } st = sq.ready ? 'READY' : sq.stalled || !available(team, type) ? 'ON HOLD' : ''; }
        else if (sq) dim = true;
      } else {
        const list = team.queues[cat];
        count = list.filter((i) => i.type === type).length;
        const cur = activeItem(team, cat);
        if (cur && cur.type === type) { p = cur.progress; st = cur.stalled ? 'ON HOLD' : ''; }
        else if (count) st = available(team, type) ? 'QUEUED' : 'ON HOLD';   // (its producer is lost)
        else if (list.length) dim = true;
      }
      el.clock.style.setProperty('--p', p);
      el.clock.hidden = !(p > 0 && p < 1);
      if (el.st.textContent !== st) el.st.textContent = st;
      el.btn.classList.toggle('ready', st === 'READY');
      el.btn.classList.toggle('hold', st === 'ON HOLD');
      el.btn.classList.toggle('dim', dim);
      const ct = count > 1 ? String(count) : '';
      if (el.ct.textContent !== ct) el.ct.textContent = ct;
    }
    // A structure ready to place opens a folded console, once (it can be folded again while it waits).
    if (buildReady && !buildReadyWas && document.body.classList.contains('fold')) setFold(false);
    buildReadyWas = buildReady;
    updateSelbar();
    updateSquads();
  }

  // Context buttons for the current selection.
  let selSig = '', sellArmed = null, selOn = false;
  function updateSelbar() {
    const sel = G.selection.filter((e) => e.alive);
    // body.sel-on: portrait touch screens show the panel in the console, in place of the squad row (style.css).
    if (!sel.length) { ui.selbar.hidden = true; selSig = ''; if (selOn) { selOn = false; document.body.classList.remove('sel-on'); } return; }
    ui.selbar.hidden = false;
    if (!selOn) { selOn = true; document.body.classList.add('sel-on'); selMore(); }
    const one = sel.length === 1 ? sel[0] : null;
    ui.selName.textContent = one ? (one.def.name + (one.def.carry ? ` · ${(one.cargo || []).length}/${one.def.carry} aboard` : '') + (one.rank ? ' · ' + VET.names[one.rank] : '') + (hostile(one.team, G.me) ? ' · enemy' : one.team !== G.me ? ' · ally' : '')) : `${sel.length} units`;
    const hp = one ? one.hp / one.maxHp : sel.reduce((s, e) => s + e.hp / e.maxHp, 0) / sel.length;
    ui.selHp.style.setProperty('--p', Math.max(0, hp));
    ui.selHp.dataset.state = hp > 0.5 ? 'ok' : hp > 0.25 ? 'warn' : 'low';
    const own = sel.filter((e) => e.team === G.me);
    const fighters = own.filter((e) => e.kind === 'unit' && !e.def.harvester && !e.def.lift && (e.def.weapon || e.cls === 'air'));
    const bld = one && one.kind === 'bld' && one.team === G.me ? one : null;
    const btns = [];
    if (own.some((e) => e.kind === 'unit' && e.def.deploys)) btns.push(['deploy', 'DEPLOY']);
    if (fighters.length) btns.push(['hunt', 'ATTACK'], ['guard', 'GUARD']);
    if (fighters.length) btns.push(['span', 'ATTACK GROUND']);
    if (own.some((e) => e.kind === 'unit')) btns.push(['stop', 'STOP']);
    if (own.some((e) => e.inHouse)) btns.push(['exit', 'EXIT']);
    if (own.some((e) => e.kind === 'unit' && e.def.carry && (e.cargo || []).length)) btns.push(['unload', 'UNLOAD HERE']);
    if (own.some((e) => e.kind === 'unit' && e.def.ferry && (e.cargo || []).length)) btns.push(['dropat', 'UNLOAD AT']);
    if (own.some((e) => canService(e) && e.hp < e.maxHp) && hasBuilt(G.teams[G.me], 'depot')) btns.push(['svc', 'REPAIR']);
    if (bld) {
      if (canRally(bld)) {
        if (producersOfType(bld).length > 1) btns.push(['primary', activeProducer(bld) === bld ? 'PRIMARY ✓' : 'PRIMARY']);
        btns.push(['rally', 'RALLY']);
        if (bld.rally) btns.push(['norally', 'NO RALLY']);
      }
      if (bld.type === 'tech' && bld.buildT >= 1) { const r = G.teams[G.me].research; btns.push(['upgrades', r ? `UPGRADES ${Math.floor(r.progress * 100)}%` : 'UPGRADES']); }
      btns.push(['repair', bld.repairing ? 'REPAIRING' : 'REPAIR']);
      if (bld.type !== 'cy') btns.push(['sell', sellArmed === bld ? 'CONFIRM' : 'SELL']);
    }
    btns.push(['close', '✕']);
    const armed = { span: !!aimSpan, dropat: !!aimDrop };
    const sig = btns.map((b) => b.join(':') + (armed[b[0]] ? '*' : '')).join('|');
    if (sig !== selSig) {
      selSig = sig;
      const ico = (a) => (PC_PROTO && !isTouch && BTN_ICON[a] ? ` class="cmd-ico-${BTN_ICON[a]}${armed[a] ? ' cmd-armed' : ''}"` : '');
      ui.selBtns.innerHTML = btns.map(([a, l]) => `<button type="button" data-act="${a}"${ico(a)}${(a === 'repair' && bld && bld.repairing) || armed[a] ? ' aria-pressed="true"' : ''}>${l}</button>`).join('');
    }
    selMore();
  }
  // The fade on the selection buttons' right edge (touch screens), while some are scrolled out of sight.
  function selMore() { const b = ui.selBtns; b.classList.toggle('more', b.scrollLeft + b.clientWidth < b.scrollWidth - 2); }
  ui.selBtns.addEventListener('scroll', selMore, { passive: true });
  ui.selBtns.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !G) return;
    const act = b.dataset.act;
    const sel = G.selection.filter((x) => x.alive);
    const own = sel.filter((x) => x.team === G.me);
    const bld = sel.length === 1 && sel[0].kind === 'bld' && sel[0].team === G.me ? sel[0] : null;
    if (act === 'deploy') {
      const made = own.filter((u) => u.kind === 'unit' && u.def.deploys).map(deployFob).filter(Boolean);
      if (made.length) select(made.length === 1 ? [made[0]] : []);
    } else if (act === 'hunt') {
      if (!enemyBaseKnown()) evaCalm('Enemy base not located', 4);   // pick a target, or scout first
      else { commandHunt(own.filter((u) => u.kind === 'unit' && (u.def.weapon || u.cls === 'air'))); eva('Attacking enemy base'); Sound.ack('attack'); }
    }
    else if (act === 'exit') { commandExit(own.filter((u) => u.inHouse)); Sound.ack('inf'); }
    else if (act === 'unload') {
      const full = own.filter((x) => x.kind === 'unit' && x.def.carry && (x.cargo || []).length);
      for (const u of full.filter((x) => x.def.lift)) commandMove([u], u.x, u.y);
      const apcs = full.filter((x) => x.def.apc || x.def.ferry);
      if (apcs.length) commandUnload(apcs);
      Sound.ack(apcs.length ? 'veh' : 'air');
    }
    else if (act === 'dropat') { aimDrop = own.filter((x) => x.kind === 'unit' && x.def.ferry && (x.cargo || []).length); evaCalm('Tap where to unload', 5); }
    else if (act === 'span') { aimSpan = own.filter((u) => u.kind === 'unit' && !u.def.harvester && !u.def.lift && (u.def.weapon || u.cls === 'air')); evaCalm('Tap the ground to attack', 5); }
    else if (act === 'guard') beginGuard(own.filter((u) => u.kind === 'unit' && !u.def.harvester));
    else if (act === 'stop') commandStop(own.filter((u) => u.kind === 'unit'));
    else if (act === 'svc') { commandRepair(own.filter((u) => canService(u) && u.hp < u.maxHp)); eva('To the Service Depot'); Sound.ack('veh'); }
    else if (act === 'primary' && bld) { setPrimary(bld); eva('Primary building set'); }
    else if (act === 'upgrades' && bld) openUpgrades();
    else if (act === 'rally' && bld) beginRally(bld);
    else if (act === 'norally' && bld) setRally(bld, null, null);
    else if (act === 'repair' && bld) setRepair(bld, !bld.repairing);
    else if (act === 'sell' && bld) {
      if (sellArmed === bld) { sellStructure(bld); select([]); sellArmed = null; eva('Structure sold'); Sound.play('sell'); }
      else { sellArmed = bld; setTimeout(() => { sellArmed = null; selSig = ''; }, 2500); }
    } else if (act === 'close') select([]);
    selSig = '';
    hudT = 0;
  });

  // ---------------------------------------------------------------------------
  // Menus
  // ---------------------------------------------------------------------------
  // The menu's pages: main (the command buttons), options (sound, graphics), info (credits, briefing).
  // The side and difficulty pickers live on the skirmish screen (MapSelect puts them in its setup slot).
  const setupEl = $('skirmishSetup');
  function menuView(v) { ui.menu.dataset.view = v; ui.menu.scrollTop = 0; }
  for (const b of ui.menu.querySelectorAll('button[data-view]')) b.addEventListener('click', () => menuView(b.dataset.view));
  function showMenu(mode) {
    ui.menu.hidden = false;
    ui.menu.dataset.mode = mode;
    menuView('main');
    ui.resumeBtn.hidden = mode !== 'pause';
    ui.quitBtn.hidden = mode !== 'pause';
    $('editorBtn').hidden = mode === 'pause';   // (testing a map from the editor would end the battle)
    $('replaysBtn').hidden = mode === 'pause';
    $('shareShotBtn').hidden = mode !== 'pause' || !G;   // (Share screenshot: during a battle, replay or watch)
    $('saveQuitBtn').hidden = mode !== 'pause' || !Net.canSave;
    $('savesBtn').hidden = mode === 'pause' && (!mission || !!Net.role || !G || !!G.spectate);
    $('savesBtn').textContent = mode === 'pause' ? 'Save or load' : 'Saved games';
    syncMapView(mode);
    disarmQuit();
    if (G && !Net.role) G.paused = true;   // (an online battle runs on: the other player is still in it)
    ui.menu.dataset.mode = mode;
    if (mode === 'pause') autosave();
    showContinue();
    if (mode === 'start') { ui.menuTitle.textContent = 'Red Horizon'; ui.menuSub.textContent = 'Welcome back, Commander.'; ui.startBtn.textContent = 'Skirmish'; }
    if (mode === 'pause') { ui.menuTitle.textContent = 'Paused'; ui.menuSub.textContent = 'Mission time ' + fmt(G.t); ui.startBtn.textContent = 'New skirmish'; }
    if (mode === 'pause' && Net.role) { ui.menuTitle.textContent = 'Menu'; ui.menuSub.textContent = 'Online: the battle goes on while this menu is open.'; }
    syncMenuChoices();
  }
  $('manualBtn').addEventListener('click', () => Manual.open(faction));
  for (const b of ui.menu.querySelectorAll('[data-audio]')) b.addEventListener('click', () => {
    Sound.init();
    const key = b.dataset.audio;
    Sound.setOption(key, !Sound.settings[key]);
    syncMenuChoices();
  });
  // Scroll speed (computers, mouse-only): keyboard panning in screen pixels a second; Slow is the speed before 2026-12-02.
  $('edgeBtn').addEventListener('click', () => { edgeOn = !edgeOn; try { localStorage.setItem('rh-edge-scroll', edgeOn ? '1' : '0'); } catch (_) {} syncMenuChoices(); });
  $('panBtn').addEventListener('click', () => {
    const order = ['slow', 'normal', 'fast'];
    panPref = order[(order.indexOf(panPref) + 1) % 3];
    try { localStorage.setItem('rh-pan-speed', panPref); } catch (_) {}
    syncMenuChoices();
  });
  $('fpsBtn').addEventListener('click', () => { full60 = !full60; try { localStorage.setItem('rh-full60', full60 ? '1' : ''); } catch (_) {} syncMenuChoices(); });
  // HD graphics (art.js HD): kept in rh-hd, used from the next launch (the sheets and the frame's size are chosen at load).
  // From the start menu, with no battle running, the game reloads at once.
  $('hdBtn').addEventListener('click', () => {
    HD.pref = !HD.pref;
    try { localStorage.setItem('rh-hd', HD.pref ? '1' : ''); } catch (_) {}
    if (!G || G.over) { location.reload(); return; }
    syncMenuChoices();
  });
  // Unit visibility (art.js UNITVIS): Classic, Enhanced, Competitive; kept on this device, in force at once. Shown when
  // UNITVIS.offered (OFFER in art.js, the diagnostics build or ?unitvis= in the address).
  $('unitVisBtn').addEventListener('click', () => {
    const order = ['classic', 'enhanced', 'competitive'];
    UNITVIS.set(order[(order.indexOf(UNITVIS.mode) + 1) % order.length]);
    syncMenuChoices();
  });
  // HD ground (art.js HD.ground, GK): the ground painted at twice the detail with HD on; on by default on a computer, off on a
  // phone (rh-hd-ground '1' / '0'). Chosen at launch, as HD graphics.
  $('hdGroundBtn').addEventListener('click', () => {
    HD.groundPref = !HD.groundPref;
    try { localStorage.setItem('rh-hd-ground', HD.groundPref ? '1' : '0'); } catch (_) {}
    if (HD.pref && (!G || G.over)) { location.reload(); return; }
    syncMenuChoices();
  });
  // A changed HD choice in a battle (owner, 2026-12-02: "Takes effect the next time the game opens" was missed): Restart now.
  // A skirmish is saved first (Continue picks it up); watching the computers just restarts; online it waits for the battle's end.
  $('hdRestart').addEventListener('click', () => {
    if (Net.role && G && !G.over) return;
    const b = $('hdRestart'); b.disabled = true; b.textContent = 'Restarting…';
    Promise.resolve(autosave()).catch(() => {}).then(() => location.reload());
  });
  // Colours (look.js LOOK_STYLE): the Tiberian Sun mood or the Red Alert 2 test (bright, saturated daylight). Changes at once.
  $('styleBtn').addEventListener('click', () => { setLookStyle(LOOK_STYLE === 'ra2' ? 'ts' : 'ra2'); syncMenuChoices(); });
  function syncStyle() {
    const b = $('styleBtn'), ra2 = LOOK_STYLE === 'ra2';
    b.setAttribute('aria-pressed', String(ra2));
    b.textContent = 'Colours: ' + (ra2 ? 'Red Alert 2 (test)' : 'Tiberian Sun');
    $('styleStatus').textContent = ra2 ? 'Bright, saturated midday light in the spirit of Red Alert 2. A test, still being tuned.' : 'Muted colours, a low sun and drifting cloud shadows.';
  }
  function syncHd() {
    { const r = $('hdRestart'), want = HD.pref !== HD.on || (HD.on && HD.groundPref !== HD.ground), online = !!(Net.role && G && !G.over);
      r.hidden = !want || (typeof WebGL2RenderingContext === 'undefined');
      r.disabled = online;
      r.textContent = online ? 'Restart after this battle to use it' : mission && G && !G.over && !G.spectate ? 'Restart now (your battle is saved: Continue)' : 'Restart now'; }
    const g = $('hdGroundBtn');
    g.hidden = $('hdGroundStatus').hidden = !HD.pref;
    g.setAttribute('aria-pressed', String(HD.groundPref));
    g.textContent = 'HD ground: ' + (HD.groundPref ? 'on' : 'off');
    $('hdGroundStatus').textContent = HD.groundPref !== HD.ground && HD.on ? 'Takes effect the next time the game opens.'
      : HD.groundPref ? (HD.phone ? 'Sharper ground. Test: uses four times the memory for the ground; if the game reloads in a battle, turn it off.' : 'The ground at twice the detail.')
      : 'The ground at the classic detail (less memory).';
    { const u = $('unitVisBtn'), us = $('unitVisStatus'), M = UNITVIS.mode, ok = UNITVIS.supported();
      u.hidden = us.hidden = !UNITVIS.offered;
      u.textContent = 'Unit visibility: ' + (M === 'classic' ? 'Classic' : M === 'enhanced' ? 'Enhanced (Recommended)' : 'Competitive') + (M !== 'classic' && !ok ? ' (unavailable)' : '');
      us.textContent = M === 'classic' ? 'Units as they have always looked.'
        : !ok ? 'Not available with these graphics: it needs WebGL 2, which this device is not using, so units are drawn Classic.'
        : M === 'enhanced' ? 'Units lit a little brighter, soldiers a little larger, stronger team colours and a faint team-colour edge.'
        : 'As Enhanced, with a clear team-colour edge round every unit.'; }
    const b = $('hdBtn'), gl2 = typeof WebGL2RenderingContext !== 'undefined';
    b.setAttribute('aria-pressed', String(HD.pref));
    b.textContent = 'HD graphics: ' + (HD.pref ? 'on' : 'off');
    $('hdStatus').textContent = !gl2 ? 'Needs WebGL 2, which this device does not have.'
      : HD.pref !== HD.on ? 'Takes effect the next time the game opens.'
      : HD.on ? 'Sharp, smooth units and buildings. Uses more graphics power and memory.' : 'Classic pixel look.';
  }
  // Full screen (the PC and Mac app only: preload.js rhDesktop.fullScreen; an older app without it shows no button). The app
  // remembers it and opens that way; F11 switches it too, and the button follows.
  if (window.rhDesktop && rhDesktop.fullScreen) {
    const fb = $('fullBtn');
    const show = (on) => { fb.setAttribute('aria-pressed', String(on)); fb.textContent = 'Full screen: ' + (on ? 'on' : 'off'); };
    fb.hidden = $('fullStatus').hidden = false;
    fb.addEventListener('click', () => rhDesktop.fullScreen(fb.getAttribute('aria-pressed') !== 'true').then(show, () => {}));
    if (rhDesktop.onFullScreen) rhDesktop.onFullScreen(show);
    rhDesktop.fullScreen().then(show, () => {});
  }
  function syncFps() {
    const b = $('fpsBtn');
    b.setAttribute('aria-pressed', String(full60));
    b.textContent = 'Frame rate: ' + (full60 ? '60 fps' : '30 fps');
    $('fpsStatus').textContent = full60 ? 'Smoothest, but the device runs warmer and uses more battery.'
      : 'Cooler and lighter on the battery. Switch to 60 fps for smoother scrolling.';
  }
  $('trackBtn').addEventListener('click', () => { Sound.init(); Sound.setOption('music', true); Sound.music.skip(); syncMenuChoices(); });
  for (const [id, key] of [['musicVol', 'musicVol'], ['sfxVol', 'sfxVol']]) {
    $(id).addEventListener('input', (e) => { Sound.init(); Sound.setVolume(key, e.target.value / 100); });
    // Let go of the effects slider and a sample plays, so the level can be judged.
    if (id === 'sfxVol') $(id).addEventListener('change', () => Sound.play && Sound.play('rifle'));
  }
  function syncMenuChoices() {
    $('musicVol').value = Math.round(Sound.settings.musicVol * 100); $('sfxVol').value = Math.round(Sound.settings.sfxVol * 100);
    for (const b of ui.menu.querySelectorAll('[data-audio]')) b.setAttribute('aria-pressed', String(!!Sound.settings[b.dataset.audio]));
    $('trackName').textContent = '· ' + Sound.music.name;
    $('audioStatus').textContent = 'Sound: ' + Sound.status();
    syncFps(); syncHd(); syncStyle();
    $('panBtn').textContent = 'Scroll speed: ' + panPref[0].toUpperCase() + panPref.slice(1);
    $('edgeBtn').hidden = $('edgeStatus').hidden = !PC_PROTO;   // (edge scrolling: the PC test build only, for now)
    $('edgeBtn').textContent = 'Edge scroll: ' + (edgeOn ? 'on' : 'off'); $('edgeBtn').setAttribute('aria-pressed', String(edgeOn));
    for (const b of setupEl.querySelectorAll('[data-faction]')) b.setAttribute('aria-pressed', String(b.dataset.faction === faction));
    for (const b of setupEl.querySelectorAll('[data-diff]')) b.setAttribute('aria-pressed', String(b.dataset.diff === diffKey));
    ui.menu.dataset.faction = faction;
  }
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function hideMenu() { ui.menu.hidden = true; if (G && !G.over) G.paused = false; }
  function togglePause() {
    if (!G || G.over) return;
    if (G.paused) hideMenu(); else showMenu('pause');
  }
  for (const b of ui.menu.querySelectorAll('[data-faction]')) b.addEventListener('click', () => {
    faction = b.dataset.faction;
    try { localStorage.setItem('ps-faction', faction); } catch (_) {}
    syncMenuChoices();
  });
  for (const b of ui.menu.querySelectorAll('[data-diff]')) b.addEventListener('click', () => {
    diffKey = b.dataset.diff;
    try { localStorage.setItem('ps-diff', diffKey); } catch (_) {}
    syncMenuChoices();
  });
  $('continueBtn').addEventListener('click', () => {
    const b = $('continueBtn');
    b.disabled = true; b.textContent = 'Loading…';
    continueMission('auto', autoEntry ? autoEntry.where : 'device').finally(() => { b.disabled = false; showContinue(); });
  });
  // Saved games (the menu's own page): the autosave and three slots. In a skirmish (the pause menu) a slot takes the battle
  // under way; any save can be loaded. Overwriting, loading over a battle and deleting take a second tap.
  const svList = $('savesList'), svNote = $('savesNote');
  let svArmed = null, svBusy = false;
  const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' days ago'; };
  const canSaveHere = () => ui.menu.dataset.mode === 'pause' && mission && G && !G.over && !Net.role;
  function svStatus(t) {
    svNote.textContent = t || (SaveGame.synced ? 'Signed in: your saves are kept in your account too, so you can continue them on any device where you sign in.'
      : SaveGame.canSync ? 'Saves are kept on this device. Sign in (Profile) to continue them on your other devices.' : 'Saves are kept on this device (this browser cannot keep them in your account).');
  }
  async function renderSaves(note) {
    svArmed = null;
    svStatus(note || 'Looking…');
    const l = await SaveGame.list();
    const here = canSaveHere();
    svList.innerHTML = l.map((e) => {
      const m = e.meta, name = e.slot === 'auto' ? 'Autosave' : 'Slot ' + e.slot;
      const map = m && MAPS[validMap(m.map)];
      const bits = m ? [saveLine(m), map ? map.name : '', 'saved ' + ago(m.at), e.where === 'account' ? 'from your account' : SaveGame.synced && m.uid === Account.uid ? 'here and in your account' : 'on this device'].filter(Boolean).join(' · ') : 'Empty';
      return `<li data-slot="${e.slot}" data-where="${e.where || ''}"><div><b>${name}</b><small>${esc(bits)}</small></div><div class="sv-btns">`
        + (here && e.slot !== 'auto' ? `<button type="button" class="pf-btn" data-sv="save">${m ? 'Save over' : 'Save here'}</button>` : '')
        + (m ? `<button type="button" class="pf-btn on-go" data-sv="load">Load</button><button type="button" class="pf-btn" data-sv="del">Delete</button>` : '')
        + '</div></li>';
    }).join('');
    svStatus(note);
  }
  $('savesBtn').addEventListener('click', () => { menuView('saves'); renderSaves(); });
  svList.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-sv]'), li = btn && btn.closest('li');
    if (!btn || svBusy) return;
    const act = btn.dataset.sv, slot = li.dataset.slot, filled = !!li.querySelector('[data-sv="load"]');
    const needsSecond = act === 'del' || (act === 'save' && filled) || (act === 'load' && canSaveHere());
    if (needsSecond && svArmed !== btn) {
      if (svArmed) svArmed.textContent = svArmed.dataset.was;
      svArmed = btn; btn.dataset.was = btn.textContent;
      btn.textContent = act === 'del' ? 'Tap again to delete' : act === 'save' ? 'Tap again to overwrite' : 'Tap again: this battle ends';
      setTimeout(() => { if (svArmed === btn) { btn.textContent = btn.dataset.was; svArmed = null; } }, 3000);
      return;
    }
    svBusy = true;
    try {
      if (act === 'save') {
        if (!canSaveHere()) return;
        svStatus('Saving…');
        await SaveGame.save(saveView(), slot);
        eva('Game saved');
        await renderSaves(SaveGame.synced ? 'Saved to slot ' + slot + '. It goes up to your account in the background.' : 'Saved to slot ' + slot + '.');
      } else if (act === 'load') {
        svStatus(li.dataset.where === 'account' ? 'Fetching it from your account…' : 'Loading…');
        const ok = await continueMission(slot, li.dataset.where === 'account' ? 'account' : 'device');
        if (!ok) await renderSaves('That save could not be loaded. Check the connection and try again.');
        else menuView('main');
      } else if (act === 'del') {
        await SaveGame.remove(slot);
        await renderSaves();
        showContinue();
      }
    } finally { svBusy = false; }
  });
  // Skirmish opens the skirmish lobby (maps.js MapSelect): its places, sides, teams and map. Start builds the battle behind
  // it, and the lobby stays up with the bar under your name until the battle is ready (BattleBoot), then closes.
  // (the map editor, editor.js: Play opens the lobby on its map, Explore goes straight in)
  const openSkirmish = (sel) => {
    if (sel) mapId = sel;
    MapSelect.open(mapId, (cfg, watch) => {
      mapId = cfg.map; skirmishSides = cfg.sides;
      if (!watch) { faction = cfg.sides[0].faction; diffKey = cfg.diff; if (MapSelect.faction) try { localStorage.setItem('ps-faction', MapSelect.faction); } catch (_) {} }
      if (typeof Preload !== 'undefined') Preload.stop();
      setTimeout(() => {
        endPlace();
        if (watch === 'explore') startExplore(); else if (watch && (Account.owner || DIAG.on)) startWatch(); else { const t = performance.now(); startMission(); BootT.add('battle setup (startMission)', t); }   // (Watch: the owner, or the diagnostics build without signing in)
        hideMenu();
        const spectate = !!G.spectate;
        BattleBoot.hook = { progress: (f) => MapSelect.progress(f), done() { MapSelect.close(); } };
      }, 30);
    });
  };
  ui.startBtn.addEventListener('click', () => openSkirmish());
  window.EditorHooks = {
    play: (id) => openSkirmish(id),   // (opened from the menu, which stays up under it)
    explore: (id) => { mapId = id; endPlace(); startExplore(); hideMenu(); },
    // The editor's real view: the map built as in a battle (empty, no fog, seed 1 so a plot's houses stay put while
    // editing), rebuilt after each change with the camera kept. G.editing: no Loading card (the ground streams in).
    live(id) {
      const keep = G && G.editing ? { x: cam.x, y: cam.y, z: cam.z } : null, was = G && G.editing ? G : null;
      Net.leave();
      if (mission) Report.quit();
      endPlace();
      newWorld(faction, diffKey, 1, 0, false, id, null, true);
      online = null; mission = false;
      G.spectate = true; G.mapViewUsed = true; G.speed = 1; G.weather = null; G.editing = true;
      G.editMap = [mapTheme(id), MAPS[id].bridge || '', MAPS[id].bridgeW || 0, MAPS[id].mesas || []];   // (editorCarry)
      G.seen = new Uint8Array(NCELLS).fill(1); for (const f of G.fog) f.fill(1);
      afterNewWorld(faction);
      if (was) try { this.carried = editorCarry(was, G); } catch (err) { this.carried = null; }   // (art.js: the unchanged ground and crags kept)
      if (keep) Object.assign(cam, keep); else { cam.z = 1; centerOn(WORLD / 2, WORLD / 2); }
      clampCam();
      hideMenu();
    },
    leave() { endPlace(); startGame(); showMenu('start'); },
    rect: () => canvas.getBoundingClientRect(),
    s2w: (sx, sy) => s2w(sx, sy),   // canvas px -> world px on the ground
    w2s(x, y) { const [vx, vy] = toView(...hillPt(x, y)); return [(vx - cam.x) * cam.z, (vy - cam.y) * cam.z]; },
    panBy(dx, dy) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(); },
    zoom: () => cam.z,
    zoomTo(sx, sy, z) { const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z; cam.z = snapZ(z); cam.x = wx - sx / cam.z; cam.y = wy - sy / cam.z; clampCam(); },   // (z wanted: the editor keeps it, as snapZ steps it)
  };
  ui.resumeBtn.addEventListener('click', hideMenu);
  // Map view (the owner's tool for tuning maps, 2026-11-21): the whole map shown, starting places and
  // every unit, in a skirmish only. The button shows only to the owner's account; a match where it was
  // used says so in its report (stats.mapView). Off again after a saved game is continued (save.js).
  const mapViewOn = () => !!(G && G.seen !== G.fog[G.me]);
  function syncMapView(mode) {
    const b = $('mapViewBtn'), on = mapViewOn();
    b.hidden = mode !== 'pause' || !!Net.role || !Account.owner || G.watching || !!G.spectate;
    const s = $('speedBtn'); s.hidden = mode !== 'pause' || !G || !G.spectate; s.textContent = 'Speed: ' + ((G && G.speed) || 1) + 'x';
    b.setAttribute('aria-pressed', String(on)); b.textContent = 'Map view (owner): ' + (on ? 'whole map' : 'off');
  }
  $('mapViewBtn').addEventListener('click', () => {
    if (!G || Net.role || !Account.owner) return;
    if (mapViewOn()) G.seen = G.fog[G.me];
    else { G.seen = new Uint8Array(NCELLS).fill(1); G.mapViewUsed = true; }
    G.shroudDirty = true; radarWas = null;
    syncMapView('pause');
  });
  $('speedBtn').addEventListener('click', () => { if (G && G.spectate) { G.speed = G.speed >= 4 ? 1 : G.speed * 2; syncMapView('pause'); } });
  // Quit mission: tap twice (no dialogs, which some hosts block). The match is reported as quit,
  // with its debrief numbers so far, and the menu comes back over a fresh battlefield.
  let quitArmed = null;
  function disarmQuit() { clearTimeout(quitArmed); quitArmed = null; ui.quitBtn.textContent = 'Quit mission'; }
  ui.quitBtn.addEventListener('click', () => {
    if (!quitArmed) { ui.quitBtn.textContent = 'Tap again to quit'; quitArmed = setTimeout(disarmQuit, 3000); return; }
    disarmQuit();
    if (Net.role) { Net.surrender(); hideMenu(); return; }   // online: quitting is surrendering
    Report.quit();
    SaveGame.clear();
    endPlace();
    startGame();
    showMenu('start');
  });
  // Online co-op on the game server: save the battle and end it for everyone, to continue later (tap twice).
  let saveArmed = null;
  const saveQuit = $('saveQuitBtn');
  saveQuit.addEventListener('click', () => {
    if (!Net.canSave) return;
    if (!saveArmed) { saveQuit.textContent = 'Tap again: save and end it for everyone'; saveArmed = setTimeout(() => { saveArmed = null; saveQuit.textContent = 'Save and leave'; }, 3000); return; }
    clearTimeout(saveArmed); saveArmed = null;
    saveQuit.textContent = 'Saving…';
    Net.saveAndLeave();
    setTimeout(() => { saveQuit.textContent = 'Save and leave'; }, 8000);
  });
  setInterval(() => { if (!ui.menu.hidden) $('audioStatus').textContent = 'Sound: ' + Sound.status(); }, 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden && G && !G.paused && !G.over) showMenu('pause'); });

  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------
  let last = performance.now(), updMs = 0;
  const camWas = { x: 0, y: 0 };
  // Motion probe (?motion or #motion in the address; diagnostics only, off otherwise): one row a game frame of when it came
  // (rAF time and gap), its update and draw ms, how many 1/30 s steps it ran and how far between steps it was drawn
  // (Smooth), and where the camera and one unit ended up on the screen in device pixels, rounded as they are drawn
  // (art.js frameRound for sprites, the view's blit for the camera). window.__motion: rows, track(unit), clear().
  const MOTION = /[?&#]motion(test)?\b/.test(location.search + location.hash) ? { rows: [], steps: 0, u: null } : null;
  if (MOTION) window.__motion = { get rows() { return MOTION.rows; }, track(u) { MOTION.u = u; }, clear() { MOTION.rows = []; } };
  function motionRow(now, realDt, drawMs) {
    if (!G || G.paused || MOTION.rows.length >= 30000) return;
    const z = cam.z, k = z * DPR, vx = Math.floor(cam.x), vy = Math.floor(cam.y);
    const offX = Math.round(-(cam.x - vx) * k), offY = Math.round(-(cam.y - vy) * k);
    // The camera: where the view plane's origin is on the screen (device px), as the blit puts it.
    const r = { t: now, gap: realDt * 1000, upd: updMs, drw: drawMs, steps: MOTION.steps, a: stepAcc / STEP, z, dpr: DPR, rs: FRAME_RS,
      camX: -vx * k + offX, camY: -vy * k + offY, camRawX: -cam.x * k, camRawY: -cam.y * k,
      gpu: typeof GLR === 'object' && GLR ? GLR.gpuMs : null, frs: typeof GLR === 'object' && GLR && GLR.lit ? GLR.rs : 1, lite: !!(typeof GLR === 'object' && GLR && GLR.lite), u2: !!(typeof GLR === 'object' && GLR && GLR.u2Frame) };
    const u = MOTION.u;
    if (u && u.alive) {   // (read while Smooth still holds the in-between values: called before Smooth.restore)
      const X = u.x * VIEW.c - u.y * VIEW.s, Y = (u.x * VIEW.s + u.y * VIEW.c) * VIEW.F;
      const fr = typeof GLR === 'object' && GLR && GLR.u2 > 1 && GLR.lit ? (v) => Math.round(v * GLR.u2) / GLR.u2 : frameRound;   // (gl.js units2x: the units' own grid)
      r.subpixel = !!(GLR.lit && GLR.subpixel && u.cls !== 'air' && !(u.chute > 0));
      r.uX = ((r.subpixel ? X : fr(X)) - vx) * k + offX; r.uY = ((r.subpixel ? Y : fr(Y)) - vy) * k + offY;
      r.uRawX = (X - cam.x) * k; r.uRawY = (Y - cam.y) * k;
      r.face = facingIndex(u.face, FACINGS); r.anim = u.cls === 'inf' ? Math.floor(u.anim / 2.5) % 4 : 0;
    }
    MOTION.rows.push(r);
  }
  // The motion test (#motiontest, with #motiontest&motionrs=2 or 3 for the finer frame, gl.js): a fixed skirmish (Bridge, seed 7,
  // no computer players, the whole map shown, HD off so every link has the same 1x art, the game's own zoom for the window),
  // run on by 21 s of game time at once (so the frame's step-down, gl.js frameTick, may act), then two timed parts:
  //   tank:  one tank drives east, then turns south, the camera still (7 s)
  //   fight: 30 against 30 in the middle while W A S D pan back and forth through it, straight and diagonal (16 s)
  // Then a card with each part's frame gaps (median, p95, p99, worst), GPU ms where the browser times it, draw and update ms,
  // whether the frame scale, the screen's pixel ratio or the light dropped, and for the tank how often it was drawn where it
  // already was. Copy results puts the card's text on the clipboard. The battle can be played on afterwards.
  // Any link with -late at its end (#motiontest-late, #motiontest-default-late, #motiontest-subpixel-late...): the same
  // parts in a late game (both sides hard computer players, run on for 9 minutes of game time while loading).
  const MT = MOTION && /[?&#]motiontest\b/.test(location.search + location.hash) ? { st: 'start', t0: 0, parts: {}, el: null, late: /[?&#]motiontest[\w-]*-late\b/.test(location.search + location.hash) } : null;
  const MT_TANK = 7, MT_FIGHT = 16, MT_LATE = 540;
  // Simulated online view (#motiontest-netsim): this skirmish is drawn the way an online player's copy draws the battle
  // (net.js guestStep): every unit's place, heading and turret taken from the battle only 10 times a second (as the server's
  // snapshots), and in between either eased toward it (the game now) or glided to it in a straight line over 120 ms (net.js
  // glide-lin), switched live by its button. No network: the drawing alone, to judge orders and sudden stops either way.
  // Smooth (the in-between of steps) is off here, as for a real online copy. Looks only: the true values are put back after drawing.
  const NETSIM = /[?&#]motiontest-netsim\b/.test(location.search + location.hash) ? { lin: false, at: 0, last: 0, m: new WeakMap(), back: [] } : null;
  const NS_F = ['x', 'y', 'face', 'tface'];
  function netsimApply(now) {
    const N = NETSIM, dt = Math.min(0.1, N.last ? (now - N.last) / 1000 : 0); N.last = now;
    const snap = now - N.at >= 100; if (snap) N.at = now - Math.min(100, now - N.at - 100);
    const k = 1 - Math.exp(-dt * 14);
    N.back.length = 0;
    for (const o of G.entities) {
      if (o.kind !== 'unit' || !o.alive) continue;
      let s = N.m.get(o);
      if (!s) { s = { d: NS_F.map((f) => o[f]), to: NS_F.map((f) => o[f]), from: NS_F.map((f) => o[f]), tg: now }; N.m.set(o, s); }
      if (snap) { for (let i = 0; i < 4; i++) { s.from[i] = s.d[i]; s.to[i] = o[NS_F[i]]; } s.tg = now; }
      const lf = Math.min(1, (now - s.tg) / 120);
      for (let i = 0; i < 4; i++) {
        const v = s.to[i], ang = i >= 2;
        if (typeof v !== 'number' || typeof s.d[i] !== 'number') continue;
        if (!ang && Math.abs(v - s.d[i]) > CELL * 6) s.d[i] = v;
        else if (N.lin) s.d[i] = ang ? s.from[i] + angDiff(v, s.from[i]) * lf : s.from[i] + (v - s.from[i]) * lf;
        else s.d[i] = ang ? s.d[i] + angDiff(v, s.d[i]) * k : s.d[i] + (v - s.d[i]) * k;
      }
      N.back.push(o, o.x, o.y, o.face, o.tface);
      o.x = s.d[0]; o.y = s.d[1]; if (typeof s.d[2] === 'number') o.face = s.d[2]; if (typeof s.d[3] === 'number') o.tface = s.d[3];
    }
  }
  function netsimRestore() { const b = NETSIM.back; for (let i = 0; i < b.length; i += 5) { const o = b[i]; o.x = b[i + 1]; o.y = b[i + 2]; o.face = b[i + 3]; o.tface = b[i + 4]; } b.length = 0; }
  if (NETSIM) {
    const nb = document.createElement('button');
    nb.style.cssText = 'position:fixed;right:8px;top:calc(var(--ts, 0px) + 46px);z-index:120;font:13px monospace;padding:8px 12px;min-height:40px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
    const sync = () => { nb.textContent = 'Simulated online glide: ' + (NETSIM.lin ? 'steady 120 ms (test)' : 'ease (current game)'); };
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) nb.addEventListener(ev, (e) => e.stopPropagation());
    nb.addEventListener('click', (e) => { e.stopPropagation(); NETSIM.lin = !NETSIM.lin; sync(); });
    sync(); document.body.append(nb);
  }
  // The online glide switch (#glide=lin starts it on, #glide=ease off; net.js GLIDE_LIN): a button in online battles that
  // switches how other units' moves are drawn between snapshots, live, to judge orders and sudden stops either way.
  if (/[?&#]glide[=-]/.test(location.search + location.hash)) {
    const gb = document.createElement('button'); gb.hidden = true;
    gb.style.cssText = 'position:fixed;right:8px;top:calc(var(--ts, 0px) + 46px);z-index:120;font:12px monospace;padding:5px 10px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
    const sync = () => { gb.textContent = 'Online glide: ' + (Net.glide ? `steady (${Net.glideMs} ms)` : 'ease (current)'); gb.hidden = !(G && Net.role && !G.over); };
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) gb.addEventListener(ev, (e) => e.stopPropagation());
    gb.addEventListener('click', (e) => { e.stopPropagation(); Net.glide = !Net.glide; sync(); });
    document.body.append(gb); setInterval(sync, 500);
  }
  const MT_PANS = [[1, 1.8, 'd'], [2.6, 3.4, 'a'], [4.2, 5, 'wd'], [5.8, 6.6, 'sa'], [8, 8.8, 'd'], [9.6, 10.4, 'a'], [11.2, 12, 'sd'], [12.8, 13.6, 'wa']];
  function mtLabel() {
    const n = typeof GLR === 'object' && GLR && GLR.rsq;
    const isDefault = /[?&#]motiontest-default\b/.test(location.search + location.hash);
    const frame = (HDU ? 'HD Medium Tank and Rifleman · ' : '') + (GLR.subpixel ? 'Subpixel ground units (1x frame)' : isDefault ? `Default (${GLR.rsStart || 1}x frame)` : n ? `${n}x frame` : GLR && GLR.u2 ? `Units ${GLR.u2}x (1x frame, units on a ${GLR.u2}x layer)` : 'Baseline (1x frame)');
    return frame + ` · ${full60 ? 60 : 30} fps mode` + (MT && MT.late ? ` · late game${MT.lateN ? ` (${MT.lateN[0]} units, ${MT.lateN[1]} buildings at ${MT_LATE / 60} min)` : ''}` : '') + (NETSIM ? ` · simulated online, glide ${NETSIM.lin ? 'steady' : 'ease'}` : '');
  }
  function mtNote(txt) {
    if (!MT.el) {
      MT.el = document.createElement('div');
      MT.el.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:120;font:12px/1.35 monospace;color:#e8f0ff;background:rgba(0,0,0,0.78);padding:6px 9px;border:1px solid #567;border-radius:4px;white-space:pre;max-width:96vw;overflow:auto;max-height:90vh';
      for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) MT.el.addEventListener(ev, (e) => e.stopPropagation());
      document.body.append(MT.el);
    }
    MT.el.textContent = txt;
  }
  const mtPc = (a, q) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };
  const mtF = (v) => (v == null ? 'n/a' : v.toFixed(1));
  function mtPart(name, rows, rs0, dpr0, lite0) {
    const R = rows.slice(3), gaps = R.map((r) => r.gap), gpu = R.map((r) => r.gpu).filter((v) => typeof v === 'number');
    const o = { frames: R.length, fps: R.length / Math.max(0.001, gaps.reduce((a, b) => a + b, 0) / 1000),
      gap: [0.5, 0.95, 0.99].map((q) => mtPc(gaps, q)), worst: Math.max(...gaps), over25: gaps.filter((g) => g > 25).length, over33: gaps.filter((g) => g > 33.4).length,
      gpu: gpu.length ? [mtPc(gpu, 0.5), mtPc(gpu, 0.95)] : null, drw: mtPc(R.map((r) => r.drw), 0.95), upd: mtPc(R.map((r) => r.upd), 0.95),
      rs: [rs0, typeof GLR === 'object' && GLR && GLR.lit ? GLR.rs : 1], dpr: [dpr0, DPR], lite: [lite0, typeof GLR === 'object' && GLR ? GLR.liteN || 0 : 0], rsDown: typeof GLR === 'object' && GLR ? GLR.rsDown : null };
    // How evenly the tracked unit is drawn (device px, as in tools/sim/motion-stats.js): frames it should have moved but was drawn where it was.
    let n = 0, rep = 0, err = 0;
    for (let i = 1; i < R.length; i++) {
      const a = R[i - 1], b = R[i]; if (a.uX == null || b.uX == null) continue;
      const ideal = Math.hypot(b.uRawX - a.uRawX - (b.camRawX - a.camRawX), b.uRawY - a.uRawY - (b.camRawY - a.camRawY)), drawn = Math.hypot(b.uX - a.uX - (b.camX - a.camX), b.uY - a.uY - (b.camY - a.camY));
      if (ideal < 0.05) continue; n++; if (drawn === 0) rep++; err += (drawn - ideal) ** 2;
    }
    if (n) { o.unitRepeat = 100 * rep / n; o.unitErr = Math.sqrt(err / n); o.subpixel = R.some((r) => r.subpixel); o.grid = R[0].z * R[0].dpr / R[0].rs; }
    // The browser's own frames (every requestAnimationFrame callback, drawn or skipped) against the frames the game drew.
    const c = MT.cad;
    if (c && c.gaps.length) {
      const t = c.gaps.reduce((a, b) => a + b, 0) / 1000;
      o.raf = { hz: c.gaps.length / t, gap: [mtPc(c.gaps, 0.5), mtPc(c.gaps, 0.95), mtPc(c.gaps, 0.99)], drawnFps: c.drawn / t, drawn: c.drawn, skipped: c.skipped, why: c.why };
    }
    MT.cad = null;
    MT.parts[name] = o;
  }
  function mtText(done) {
    const L = [`Red Horizon motion test · ${mtLabel()} · ${VERSION}`, `${navigator.userAgent.replace(/^Mozilla\/5.0 /, '').slice(0, 110)}`,
      `Frame rate: ${fpsMode()}`,
      `screen ${screen.width}x${screen.height} · window ${W}x${H} · devicePixelRatio ${window.devicePixelRatio} (drawn at ${DPR}) · zoom ${cam.z} · map ${G ? G.mapId : '?'} · GPU ${typeof GLR === 'object' && GLR && GLR.gpu ? GLR.gpu.slice(0, 70) : '?'}`];
    if (HDU) { const h = hduStats, mb = (b) => (b / 1048576).toFixed(1); L.push(h.n ? `HD Medium Tank and Rifleman: ${h.n} pictures from sprites-hd, ${mb(h.bytes)} MB fetched, ${h.ms.toFixed(0)} ms to load (cutting ${h.cutMs.toFixed(0)} ms), texture memory ${mb(h.texHd)} MB (ordinary ${mb(h.texSd)} MB)` : 'HD Medium Tank and Rifleman: not loaded (needs http(s), WebGL, HD off)'); }
    for (const [k, o] of Object.entries(MT.parts)) {
      L.push('', `${k === 'tank' ? 'Single tank, camera still' : 'Busy fight, W A S D pans'} (${o.frames} frames, ${o.fps.toFixed(0)} fps average)`);
      if (o.raf) L.push(`  browser rAF   ${o.raf.hz.toFixed(1)} callbacks/s (gap median ${mtF(o.raf.gap[0])}, p95 ${mtF(o.raf.gap[1])}, p99 ${mtF(o.raf.gap[2])} ms) · drawn ${o.raf.drawnFps.toFixed(1)} fps`
        + ` · game-side cap: ${o.raf.skipped ? 'YES, skipped ' + o.raf.skipped + ' of ' + (o.raf.skipped + o.raf.drawn) + ' (' + Object.entries(o.raf.why).map(([k, v]) => k + ' ' + v).join(', ') + ')' : 'none (every callback drawn)'}`);
      L.push(`  frame gap ms  median ${mtF(o.gap[0])}  p95 ${mtF(o.gap[1])}  p99 ${mtF(o.gap[2])}  worst ${mtF(o.worst)}  (over 25 ms: ${o.over25}, over 33: ${o.over33})`);
      L.push(`  GPU ms        ${o.gpu ? `median ${mtF(o.gpu[0])}  p95 ${mtF(o.gpu[1])}` : 'n/a (this browser does not time the GPU)'}   draw CPU p95 ${mtF(o.drw)}  update p95 ${mtF(o.upd)}`);
      L.push(`  render scale  frame ${o.rs[0]}x -> ${o.rs[1]}x${o.rsDown ? ` (stepped down at game ${o.rsDown.t} s, GPU ${o.rsDown.gpu} ms)` : ''} · pixel ratio ${o.dpr[0]} -> ${o.dpr[1]} · lighter light ${o.lite[1] > o.lite[0] ? 'switched on' : 'no'}` + (o.rs[1] < o.rs[0] || o.dpr[1] < o.dpr[0] ? '  << DROPPED' : '  (no drop)'));
      if (o.unitRepeat != null) L.push(`  unit motion   ${o.subpixel ? 'anchor' : 'sprite'} still on ${o.unitRepeat.toFixed(0)}% of frames it moved · error ${o.unitErr.toFixed(2)} px · ${o.subpixel ? 'subpixel coverage' : `grid ${o.grid.toFixed(2)} device px`}`);
    }
    if (done) L.push('', 'Done: play on, Copy results, or Run again. Links: #motiontest-default, #motiontest (1x, 30 fps mode), #motiontest-60 (1x, 60 fps mode), #motiontest-subpixel, #motiontest-2x, #motiontest-3x, #motiontest-netsim; add -late for a late game (#motiontest-late, #motiontest-default-late, #motiontest-subpixel-late); #motiontest-default-hdunits (HD Medium Tank and Rifleman)');
    return L.join('\n');
  }
  function mtDone() {
    for (const k of 'wasd') keys.delete(k);
    MT.st = 'done'; mtNote(mtText(true));
    const bar = document.createElement('div'); bar.style.cssText = 'margin-top:6px;display:flex;gap:6px;white-space:normal';
    const btn = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'font:12px monospace;padding:4px 10px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px'; b.addEventListener('click', (e) => { e.stopPropagation(); f(b); }); bar.append(b); };
    btn('Copy results', (b) => { const t = mtText(false); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { b.textContent = 'Copied'; }).catch(() => { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'width:100%;height:160px'; MT.el.append(ta); ta.select(); }); });
    btn('Run again', () => location.reload());
    btn('Hide', () => { MT.el.hidden = true; });
    MT.el.append(bar);
  }
  function mtTick(now) {
    if (MT.st === 'done') return;
    if (MT.st === 'start') {   // once the start menu is up: the fixed battle
      if (!G || ui.menu.hidden) return;
      mapId = 'bridge';
      // (-late: both sides are hard computer players, run on for MT_LATE s of game time while loading: bases, armies,
      // wrecks and craters, then the same two parts)
      if (MT.late) startGame(7, [{ faction: 'allies', ally: 0, ai: true, diff: 'hard' }, { faction: 'soviets', ally: 1, ai: true, diff: 'hard' }]); else startGame(7);
      hideMenu();
      for (const t of G.teams) { t.isAI = !!MT.late; t.auto = !!MT.late; }
      if (MT.late) G.paused = true;   // (no steps but the run-on's own: below)
      MT.st = 'load'; mtNote(`Motion test · ${mtLabel()} · loading…`);
      return;
    }
    if (MT.st === 'load') {
      if (!loadFor || loadFor.g !== G || !loadFor.done) return;
      if (MT.late) {   // a slice of the run-on each frame (so the page stays alive), then on as below
        // The same battle on every link: Math.random seeded while it runs on (the battle uses it), and the battle paused
        // between slices so the game's own loop takes no steps of its own.
        MT.ff = true;
        const t1 = performance.now(), mr = Math.random;
        MT.seed = MT.seed || 7; Math.random = () => { let t = (MT.seed = (MT.seed + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        G.paused = false; clockFix = 0;
        try { while (G.t < MT_LATE && performance.now() - t1 < 250) update(STEP); } finally { Math.random = mr; clockFix = null; }
        if (G.t < MT_LATE) { G.paused = true; mtNote(`Motion test · ${mtLabel()} · running the battle on: ${Math.floor(G.t / 60)}:${String(Math.floor(G.t % 60)).padStart(2, '0')} of ${MT_LATE / 60}:00 (${G.entities.filter((e) => e.alive).length} units and buildings)`); return; }
        MT.lateN = [G.entities.filter((e) => e.alive && e.kind === 'unit').length, G.entities.filter((e) => e.alive && e.kind === 'bld').length, G.marks ? G.marks.length || 0 : 0];
      }
      for (let i = 0; G.t < 21 && i < 900; i++) update(STEP);   // (21 s of game time at once: no army, no computer players)
      G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true; radarWas = null;
      if (!MT.late) for (const e of G.entities) if (e.kind === 'unit' && Math.hypot(e.x - WORLD / 2, e.y - WORLD / 2) < CELL * 30) { e.alive = false; e.hp = 0; }
      centerOn(WORLD / 2, WORLD / 2);
      const team = G.teams[G.me], u = addUnit(team.faction === 'soviets' ? 'htank' : 'mtank', team, WORLD / 2 - CELL * 4, WORLD / 2);
      u.face = 0; commandMove([u], WORLD / 2 + CELL * 4, WORLD / 2); MT.u = u; MOTION.u = u; MOTION.rows = [];
      MT.cad = { gaps: [], last: 0, drawn: 0, skipped: 0, why: {} };
      MT.st = 'tank'; MT.t0 = now; MT.turned = false; MT.rs0 = typeof GLR === 'object' && GLR && GLR.lit ? GLR.rs : 1; MT.dpr0 = DPR; MT.lite0 = typeof GLR === 'object' && GLR ? GLR.liteN || 0 : 0;
      return;
    }
    const s = (now - MT.t0) / 1000;
    if (MT.st === 'tank') {
      if (s > 3.5 && !MT.turned) { MT.turned = true; if (MT.u.alive) commandMove([MT.u], MT.u.x, MT.u.y + CELL * 5); }
      if (s < MT_TANK) { mtNote(`Motion test · ${mtLabel()} · single tank, camera still · ${Math.ceil(MT_TANK - s)} s`); return; }
      mtPart('tank', MOTION.rows, MT.rs0, MT.dpr0, MT.lite0);
      const me = G.teams[G.me], foe = G.teams.find((t) => t.id !== G.me && hostile(t.id, G.me)), c = { x: WORLD / 2, y: WORLD / 2 };
      const army = (team, sx) => { const out = [], kinds = team.faction === 'soviets' ? ['htank', 'htank', 'v2rl', 'rifle', 'rifle', 'flamer', 'rocket'] : ['mtank', 'mtank', 'arty', 'rifle', 'rifle', 'grenadier', 'rocket'];
        for (let i = 0; i < 30; i++) out.push(addUnit(kinds[i % kinds.length], team, c.x + sx * (80 + (i % 5) * 14), c.y - 80 + Math.floor(i / 5) * 26)); return out; };
      const a = army(me, -1), b = foe ? army(foe, 1) : [];
      commandAttackMove(a, c.x + 170, c.y); if (b.length) commandAttackMove(b, c.x - 170, c.y);
      MOTION.u = a[1]; MOTION.rows = [];
      MT.cad = { gaps: [], last: 0, drawn: 0, skipped: 0, why: {} };
      MT.st = 'fight'; MT.t0 = now; MT.rs0 = typeof GLR === 'object' && GLR && GLR.lit ? GLR.rs : 1; MT.dpr0 = DPR; MT.lite0 = typeof GLR === 'object' && GLR ? GLR.liteN || 0 : 0;
      return;
    }
    if (MT.st === 'fight') {
      const pan = MT_PANS.find((p) => s >= p[0] && s < p[1]);
      for (const k of 'wasd') { if (pan && pan[2].includes(k)) keys.add(k); else keys.delete(k); }
      if (s < MT_FIGHT) { mtNote(`Motion test · ${mtLabel()} · busy fight, panning · ${Math.ceil(MT_FIGHT - s)} s`); return; }
      mtPart('fight', MOTION.rows, MT.rs0, MT.dpr0, MT.lite0);
      mtDone();
    }
  }
  // The battle is simulated in fixed steps of 1/30 s, as on the game server and in the tests, whatever the screen's
  // rate. Before, every frame ran a step: a 120 Hz screen ran four times the work for the same battle (a 3 v 3 with
  // 700 units: 577 ms of CPU per game second instead of 184), and big fights stuttered. Between steps, what moves is
  // drawn part of the way from where it was at the last step to where it is now (Smooth), so it still glides at
  // the screen's rate; the drawing is at most one step (33 ms) behind the battle.
  const STEP = 1 / 30;
  let stepAcc = 0;
  const Smooth = (() => {
    // What is blended, per list: positions, headings (turned the short way round), heights, progress.
    const ENT = ['x', 'y', 'face', 'tface', 'alt', 'roll', 'anim'], SHOT = ['x', 'y', 'gx', 'gy', 't', 'a'], FX = ['x', 'y', 'lift', 't'];
    const ANG = new Set(['face', 'tface', 'a']), FAR = CELL * 4;   // (moved further in one step: a jump, not blended)
    // Each thing's record: [step number, its values before the step..., its values now (filled in by apply)].
    let was = new WeakMap(), n = 0, t0 = 0, g0 = null, held = null;
    const back = [];
    const keepList = (list, F) => {
      for (const o of list) {
        let r = was.get(o);
        if (!r || r.length !== 2 * F.length + 1) was.set(o, r = new Array(2 * F.length + 1));
        r[0] = n; for (let i = 0; i < F.length; i++) r[i + 1] = o[F[i]];
      }
    };
    // Just before a step: where everything is now.
    function keep() {
      n++; t0 = G.t; g0 = G;
      keepList(G.entities, ENT); keepList(G.projectiles, SHOT); keepList(G.effects, FX);
    }
    // For drawing: everything that was there before the last step is put part of the way (k, 0 to 1) back from now
    // to then; restore() puts it all back, before anything else reads it.
    function blend(list, F, j) {
      const L = F.length;
      for (const o of list) {
        const r = was.get(o);
        if (!r || r[0] !== n) continue;
        const jump = Math.abs(o.x - r[1]) > FAR || Math.abs(o.y - r[2]) > FAR;
        back.push(o, r, F, 0);   // (and which values were changed, a bit each: only those are put back)
        const at = back.length - 1;
        for (let i = 0; i < L; i++) {
          const f = F[i], a = r[i + 1], b = o[f];
          r[L + i + 1] = b;
          if (typeof a !== 'number' || typeof b !== 'number' || a === b || !isFinite(a) || !isFinite(b)) continue;
          if (jump && i < 2) continue;
          if (!ANG.has(f) && Math.abs(b - a) > FAR && f !== 't' && f !== 'anim') continue;
          back[at] |= 1 << i;
          o[f] = ANG.has(f) ? b - angDiff(b, a) * j : b - (b - a) * j;
        }
      }
    }
    function apply(k) {
      back.length = 0; held = null;
      if (!G || G !== g0 || k >= 1) return;
      const j = 1 - k;
      blend(G.entities, ENT, j); blend(G.projectiles, SHOT, j); blend(G.effects, FX, j);
      held = { t: G.t, g: G };
      if (G.t - t0 < STEP * 1.5) G.t = t0 + (G.t - t0) * k;
    }
    function restore() {
      const h = held; held = null;
      for (let i = 0; i < back.length; i += 4) { const o = back[i], r = back[i + 1], F = back[i + 2], set = back[i + 3], L = F.length; for (let q = 0; q < L; q++) if (set & (1 << q)) o[F[q]] = r[L + q + 1]; }
      back.length = 0;
      if (h) h.g.t = h.t;
    }
    return { keep, apply, restore };
  })();
  // Loading: a battle (new, continued or online) starts behind a short card ("Loading", with a bar; was "Deploying forces") while this battle's sprite sheets load
  // (art.js SpriteSheets) and the ground on screen is painted (art.js makeGround), so its first seconds do not
  // stutter. A skirmish is held meanwhile; an online battle runs on (others are in it). Never longer than LOAD_MAX ms.
  // It also stays up until the frames come smoothly (SETTLE_MS without a frame 250 ms late, at most SETTLE_MAX): the
  // owner's iPhone with WebGL froze 3-4 s four times in a battle's first seconds (the graphics process, not the game's
  // code), and the battle ran on and jumped between them, with the camera catching up on a finger's moves at once.
  const RES_LOAD_MAX = 25000, LOAD_MAX = 3000, LOAD_MIN = 250, SETTLE_MS = 600, SETTLE_MAX = 20000;
  // In a lobby (BattleBoot) the wait for smooth frames may run longer (owner's iPhone, 2026-11-30: the bar sat at 93% and the
  // battle then froze for about 8 s after the lobby closed): better behind the lobby, with the bar still moving, than in battle.
  const SETTLE_MAX_LOBBY = 45000;
  let loadFor = null, loadEl = null, stillKey = null;
  let splashEl = document.getElementById('splash'), splashOk = 0, splashLast = 0;
  function loading(now) {
    if (!G || G.paused || G.over || G.editing) return false;
    if (!loadFor || loadFor.g !== G) loadFor = { g: G, since: now, done: false, at: now, slow: -1e9, nSlow: 0 };
    if (typeof GLR === 'object' && GLR) GLR.probe = !loadFor.done || now - loadFor.doneAt < 5000;   // (gl.js sync: where a freeze is)
    if (loadFor.done) return false;
    if (now - loadFor.at > 250 && !document.hidden) { loadFor.slow = now; loadFor.nSlow++; }
    if (GT) gtGap(loadFor, now - loadFor.at, loadFor.at);   // (#groundtest: the loading's long frames)
    loadFor.at = now;
    const rs = typeof GLR === 'object' && GLR && GLR.resident ? GLR.resident() : null;   // (gl.js stage 6: the whole ground, compressed)
    const t = now - loadFor.since, ready = SpriteSheets.ready() && G.ground && (rs === 'ready' || (rs !== 'building' && G.ground.missing === 0)) && (typeof cliffsReady !== 'function' || cliffsReady()) && t > LOAD_MIN;
    const most = rs === 'building' ? RES_LOAD_MAX : LOAD_MAX;
    if (GT) gtStages(loadFor, now, rs, ready);
    const hook = BattleBoot.hook;   // (loading in a lobby: its bar, not the card)
    const F = loadFor;
    if (F.finishing || ((ready || t > most) && now - loadFor.slow > SETTLE_MS) || t > (hook ? SETTLE_MAX_LOBBY : SETTLE_MAX)) {
      if (GT && !F.why) { F.endAt = now; F.why = ((ready || t > most) && now - loadFor.slow > SETTLE_MS ? (ready ? 'everything in, frames smooth' : 'gave up waiting after ' + most / 1000 + ' s, frames smooth') : 'smooth-frames cap ' + (hook ? SETTLE_MAX_LOBBY : SETTLE_MAX) / 1000 + ' s') + (hook ? ', then the map screen\'s bar ran on' : ''); }   // (#groundtest)
      // In a lobby the bar first runs on to the end (well under a second) rather than jumping there.
      if (hook && (F.bar || 0) < 0.97 && t < SETTLE_MAX_LOBBY + 2000) {
        const dt = Math.min(0.1, (now - (F.drawn || now)) / 1000); F.drawn = now;
        F.finishing = true; F.bar = Math.min(1, (F.bar || 0) + (1 - (F.bar || 0)) * Math.min(1, dt * 3) + 0.01);
        guard('boot', () => hook.progress(F.bar));
        return true;
      }
      loadFor.done = true; loadFor.doneAt = now; loadFor.t = { ms: Math.round(t), full: !ready, slow: loadFor.nSlow };
      if (hook) { BattleBoot.hook = null; guard('boot', () => { hook.progress(1); hook.done(); }); } else showLoading(false, 1);
      return false;
    }
    // The bar: 90% for what loads (sprite sheets, the ground on screen, the crags: each the share of the most it waited
    // for), the rest while the frames settle (SETTLE_MS without a late one). It never goes back.
    const part = (k, left) => { F[k] = Math.max(F[k] || 0, left); return F[k] ? 1 - left / F[k] : 1; };
    const got = (part('sp', SpriteSheets.pending || 0) + (rs ? GLR.resProgress() : part('gn', G.ground ? G.ground.missing : 1)) + (typeof cliffsProgress === 'function' ? cliffsProgress() : 1)) / 3;
    if ((ready || t > most) && !F.readyAt) F.readyAt = now;
    // (while late frames keep coming, the bar still creeps on towards 99%, so it never looks stuck)
    const bar = F.readyAt ? Math.max(0.9 + 0.1 * Math.min(1, (now - Math.max(F.readyAt, F.slow)) / SETTLE_MS), 0.9 + 0.09 * (1 - Math.exp(-(now - F.readyAt) / 8000))) : 0.9 * got;
    // What is shown moves all the time (owner, 2026-11-30: the bar "hung out in the 40s then jumped to the 90s"; the
    // compressed ground reports in big steps): it glides towards what has loaded (a couple of seconds to catch up a jump, at most 12% of the gap a frame), and
    // creeps on by itself meanwhile (slower the further it gets, never past 88% before everything has loaded).
    F.real = Math.max(F.real || 0, bar);
    const dt = Math.min(0.1, (now - (F.drawn || now)) / 1000); F.drawn = now;
    const creep = (F.readyAt ? 0.99 : 0.88) * (1 - Math.exp(-t / 12000));
    F.bar = Math.min(F.real >= 0.9 ? 0.995 : 0.88, Math.max(F.bar || 0, creep, (F.bar || 0) + (F.real - (F.bar || 0)) * Math.min(1, dt * 1.2)));
    if (hook) guard('boot', () => hook.progress(F.bar));
    else if (t > 120) showLoading(true, F.bar);   // (a fast device is ready before the card would even show)
    return true;
  }
  function showLoading(on, frac) {
    if (!loadEl) {
      if (!on) return;
      loadEl = document.createElement('div'); loadEl.id = 'deploying'; loadEl.className = 'nw-wrap';
      loadEl.innerHTML = '<div class="nw-card" role="status"><p class="nw-title">Loading</p><div class="load-bar" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>';
      document.body.append(loadEl);
    }
    clearTimeout(loadEl.hideT);
    if (!on && frac === 1 && !loadEl.hidden) {   // done: the bar full for a moment before the card goes (the battle runs on)
      const b = loadEl.querySelector('.load-bar'); b.firstChild.style.width = '100%'; b.setAttribute('aria-valuenow', 100);
      loadEl.hideT = setTimeout(() => { loadEl.hidden = true; if (GT && loadFor) loadFor.hidAt = performance.now(); }, 250);
      return;
    }
    if (on && loadEl.hidden) loadEl.querySelector('.load-bar i').style.width = '0%';
    loadEl.hidden = !on;
    if (on && frac !== undefined) { const pc = Math.round(frac * 100), b = loadEl.querySelector('.load-bar'); b.firstChild.style.width = pc + '%'; b.setAttribute('aria-valuenow', pc); }
  }
  // The ground test (#groundtest on any address, e.g. ?remaster=terrain#groundtest; docs/NOTES.md "Remaster prototype"):
  // play a skirmish as usual; once the loading card goes, the camera pans by itself from your base along a fixed route
  // (right, down, left, up-right, 2.5 s each at three quarters of a screen a second, then the same at two screens a second
  // like a flick, from where it ended; the game's zoom), then a card gives the
  // time to a playable battle, frame gaps during the pan, how often unpainted ground (a stand-in tile) was on screen,
  // the ground's main-thread time, memory where the browser tells it (not on iPhone), and which ground actually loaded
  // (art.js RM.groundPath: live, baked pictures or the phone's compressed ground, and from where). Copy results copies it.
  const GT = /[?&#]groundtest\b/.test(location.search + location.hash) ? { st: 'wait', rows: [], el: null } : null;
  // Responsiveness from navigation through play (Codex on the iPhone pair of 7a193f2): a frame loop of its own from here on,
  // its worst gaps kept per phase: menu (to map pick), map screen (pick to Start Game), loading (Start to play), play.
  if (GT) {
    GT.resp = { menu: [], 'map screen': [], loading: [], play: [] }; GT.respFrom = performance.now();
    let last = performance.now();
    const tick = (now) => {
      const gap = now - last; last = now; BootT.frames++;
      const ph = !GT.pickAt || now < GT.pickAt ? 'menu' : !GT.goAt || now < GT.goAt ? 'map screen' : !(loadFor && loadFor.endAt) || now < loadFor.endAt ? 'loading' : 'play';
      const W = GT.resp[ph]; if (gap > 50) { W.push([gap, now - gap]); W.sort((x, y) => y[0] - x[0]); if (W.length > 3) W.length = 3; }
      if (GT.st !== 'done') requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // (Codex on the iPhone pair of 857c8ec: a frame gap may be the page's drawing paused, not its thread busy. A timer of its
    // own ticks beside the frame loop, and the page's visibility and lifecycle are logged: a gap the timer also shows is the
    // thread blocked; one it does not is frames held back while timers ran.)
    GT.life = []; GT.hb = [];
    for (const [t, ev] of [[document, 'visibilitychange'], [window, 'pagehide'], [window, 'pageshow'], [document, 'freeze'], [document, 'resume'], [window, 'blur'], [window, 'focus']])
      t.addEventListener(ev, () => { if (GT.life.length < 60) GT.life.push([ev === 'visibilitychange' ? 'now ' + document.visibilityState : ev, performance.now()]); });
    let hbLast = performance.now();
    const hb = () => { const now = performance.now(), gap = now - hbLast; hbLast = now; if (gap > 150 && GT.hb.length < 200) GT.hb.push([now - gap, gap]); if (GT.st !== 'done') setTimeout(hb, 50); };
    setTimeout(hb, 50);
    // &autostart=S (seconds after the page began to load, default 30): the same way to Start Game in every run, by itself:
    // the skirmish screen opened and the map picked as soon as the menu answers (from 3 s), then Start Game at S s, or as
    // soon as the map screen is ready if later (the card says so). &gtmap=<id> picks the map (default river, Three Crossings).
    const am = /[?&]autostart(?:=(\d+))?\b/.exec(location.search);
    if (am) {
      const S = (+am[1] || 30) * 1000, mapId = (/[?&]gtmap=([a-z0-9]+)/.exec(location.search) || [, 'river'])[1];
      GT.auto = { S, mapId, step: 0 };
      const go = () => document.querySelector('#maps [data-map-go]'), ready = () => go() && !/Loading/.test(go().textContent);
      const step = () => {
        const A = GT.auto, now = performance.now(), sb = document.getElementById('startBtn'), ms = document.getElementById('maps');
        if (GT.goAt || (A.step > 1 && ms && ms.hidden)) { A.byHand = A.step < 3; return; }   // (a Start Game or a closed map screen not its own: autostart stands down, and the card says so)
        if (A.step === 0 && now > 3000 && sb && sb.offsetParent) { sb.click(); A.step = 1; }
        else if (A.step === 1 && ready()) { const m = document.querySelector(`#maps [data-map="${mapId}"]`); if (m) { m.click(); A.step = 2; } }
        else if (A.step === 2 && ready() && now >= S) { A.late = now - S > 500 ? now - S : 0; go().click(); A.step = 3; return; }
        setTimeout(step, 100);
      };
      setTimeout(step, 100);
    }
  }
  const GT_LEGS = [[1, 0, 0.75], [0, 1, 0.75], [-1, 0, 0.75], [0.7, -0.7, 0.75], [1, 0, 2], [0, 1, 2], [-1, 0, 2], [0.7, -0.7, 2]], GT_LEG = 2.5;
  const gtHeap = () => (performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null);
  function gtTick(now) {
    if (!G || !loadFor || loadFor.g !== G) return;
    if (GT.st === 'wait') {
      if (!loadFor.done) { const h = gtHeap(); if (h != null) GT.peak = Math.max(GT.peak || 0, h); return; }
      GT.st = 'settle'; GT.at = now; GT.playAt = performance.now(); GT.load = loadFor.t; GT.atReady = { missing: G.ground ? G.ground.missing : null, path: RM.groundPath() };
      const yard = G.entities.find((e) => e.kind === 'bld' && e.team === G.me && e.type === 'cy'), st = G.teams[G.me].start;
      if (yard) centerOn(yard.x + 40, yard.y - 30); else if (st) centerOn((st.cx + 0.5) * CELL, (st.cy + 0.5) * CELL);   // (as a new battle opens)
      return;
    }
    if (GT.st === 'settle') { if (now - GT.at > 1000) { GT.st = 'pan'; GT.at = now; GT.last = now; } return; }
    if (GT.st !== 'pan') return;
    const t = (now - GT.at) / 1000, leg = Math.floor(t / GT_LEG), dt = (now - GT.last) / 1000; GT.last = now;
    const gr = G.ground, h = gtHeap();
    if (GT.rows.length || dt > 0) GT.rows.push({ fast: leg >= 4, gap: dt * 1000, miss: gr ? gr.missing || 0 : 0, blocky: gr ? gr.blocky || 0 : 0, gms: gr ? gr.ms || 0 : 0, made: gr ? gr.made || 0 : 0 });
    if (h != null) GT.peak = Math.max(GT.peak || 0, h);
    if (leg >= GT_LEGS.length) { GT.st = 'done'; gtShow(); return; }
    const [dx, dy, sp] = GT_LEGS[leg], v = (W / cam.z) * sp * Math.min(dt, 0.1);
    cam.x += dx * v; cam.y += dy * v; clampCam();
  }
  // Loading stages for the card (times from Start Game): when each thing the loading card waits for was first in, the
  // compressed ground's stages (gl.js resStats().tr), the asset downloads (Resource Timing) and the long frames meanwhile.
  if (GT && performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(2000);
  if (GT) document.addEventListener('click', (e) => { const c = e.target.closest && e.target.closest('[data-map-go], [data-map]'); if (c && !GT.goAt) { const k = c.matches('[data-map-go]') ? 'goAt' : 'pickAt'; GT[k] = performance.now(); GT[k + 'By'] = e.isTrusted ? 'a tap' : 'the script'; } }, true);   // (only the first Start Game counts, and picks before it)   // (the map screen: map picked, Start Game)
  function gtGap(F, gap, at) {
    const L = F.gaps || (F.gaps = []);
    if (gap > 250) { F.slowMs = (F.slowMs || 0) + gap; }
    L.push([gap, at]); L.sort((a, b) => b[0] - a[0]); if (L.length > 4) L.length = 4;
  }
  function gtStages(F, now, rs, ready) {
    const S = F.st || (F.st = { since: F.since });
    const first = (k, v) => { if (v && !S[k]) S[k] = now; };
    first('sprites', SpriteSheets.ready()); first('ground', G.ground && (rs === 'ready' || (rs !== 'building' && G.ground.missing === 0)));
    first('crags', typeof cliffsReady !== 'function' || cliffsReady()); first('ready', ready);
    if (rs === 'building') { const st = GLR.resStats && GLR.resStats(); if (st && st.state === 'marks') first('marks', true); }
  }
  // The compressed sheets one by one: when each download finished on the network (Resource Timing responseEnd), when the
  // game had its bytes (gl.js, after the main thread got round to it) and when it was on the GPU: download against the
  // main thread's wait against the upload.
  function gtSheetLines(tr, r, d) {
    // Each sheet's own download (Codex review of c4263cf): the Resource Timing entry for the very URL gl.js asked for, begun
    // and ended inside that fetch's own window (a 3 ms tolerance), so a lobby preload or a repeat of the same file is never
    // taken for it. A sheet with no such entry, or more than one, is counted as unmatched and left out.
    const sh = (tr.sheets || []).filter(Boolean), TOL = 3;
    if (!sh.length) return [];
    if (!performance.getEntriesByType) return ['  sheets on the network: unavailable (no Resource Timing)'];
    const all = performance.getEntriesByType('resource');
    let netLast = 0, lag = 0, lagMax = 0, n = 0, amb = 0;
    for (const [f0, f1, , path] of sh) {
      const url = new URL(path, location.href).href, hit = all.filter((e) => e.name === url && e.startTime >= f0 - TOL && e.responseEnd > 0 && e.responseEnd <= f1 + TOL);
      if (hit.length !== 1) { if (hit.length > 1) amb++; continue; }
      const e = hit[0].responseEnd; n++; netLast = Math.max(netLast, e);
      const l = Math.max(0, f1 - e); lag += l; lagMax = Math.max(lagMax, l);
    }
    const up = `compressedTexImage2D JS call time ${d(tr.up)} in all, worst ${d(tr.upMax || 0)} a sheet (the call only, not the GPU finishing)`;
    if (!n) return [`  sheets on the network: unavailable (0 of ${sh.length} matched to their own download${amb ? ', ' + amb + ' ambiguous' : ''}) · ${up}`];
    return [`  sheets on the network (${n} of ${sh.length} matched${amb ? ', ' + amb + ' ambiguous' : ''}): last downloaded ${r(netLast)} · bytes in the game's hands last ${r(tr.last)} · waiting on the main thread after download ${d(lag)} added up, worst ${d(lagMax)} · ${up}`];
  }
  // The coarse startup jobs (art.js BootT) and the loading frames' parts (guard), put against the longest frames: what ran
  // inside each, longest first.
  function gtTaskLines(r, d) {
    const L = [], ev = BootT.ev, F = loadFor;
    const tot = {};
    for (const [nm, a, b] of ev) { const k = nm.replace(/ (allies|soviets|burnt)\d*$| \d+$/, ''); const o = tot[k] || (tot[k] = { n: 0, ms: 0, max: 0 }); o.n++; o.ms += b - a; o.max = Math.max(o.max, b - a); }
    const top = Object.entries(tot).filter(([k]) => !/^frame: /.test(k)).sort((x, y) => y[1].ms - x[1].ms).slice(0, 8);
    if (top.length) L.push('  startup jobs (wall time; async ones overlap): ' + top.map(([k, o]) => `${k} ${o.n > 1 ? o.n + 'x ' : ''}${d(o.ms)}${o.n > 1 ? ' (max ' + d(o.max) + ')' : ''}`).join(' · '));
    const parts = GT.parts ? Object.entries(GT.parts).sort((x, y) => y[1] - x[1]).slice(0, 5) : [];
    if (parts.length) L.push('  loading frames\' main-thread time by part: ' + parts.map(([k, v]) => `${k} ${d(v)}`).join(' · '));
    // Each long frame: the work done on the main thread inside it (the frame's parts, a long draw's own parts, the cutting
    // slices, the battle's set-up), what is left untimed, and apart from that the async jobs that only overlapped it
    // (decodes: the browser's own threads, so their wall time is not the frame's).
    const SYNC = /^(frame: |draw\/|sprite cut \(asking\)|battle setup|ground setup|ground scenery)/, ASYNC = /decode/;
    for (const [gap, at] of (F && F.gaps) || []) {
      if (gap < 250) continue;
      const end = at + gap, cut = (e) => Math.min(e[2], end) - Math.max(e[1], at), inn = ev.filter((e) => e[2] > at && e[1] < end);
      const sync = inn.filter((e) => SYNC.test(e[0]) && !/^frame: draw$/.test(e[0])).map((e) => [e[0], cut(e)]).filter((x) => x[1] > 10);
      const drawW = inn.filter((e) => e[0] === 'frame: draw').reduce((a, e) => a + cut(e), 0), drawParts_ = sync.filter((x) => /^draw\//.test(x[0])).reduce((a, x) => a + x[1], 0);
      if (drawW - drawParts_ > 10) sync.push(['draw (other)', drawW - drawParts_]);
      const sum = sync.reduce((a, x) => a + x[1], 0);
      const by = new Map(); for (const [k, v] of sync) by.set(k, (by.get(k) || 0) + v);
      const list = [...by].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => `${k} ${d(v)}`);
      const asy = [...new Set(inn.filter((e) => ASYNC.test(e[0])).map((e) => e[0]))].slice(0, 3);
      L.push(`  frame of ${d(gap)} at ${r(at)}: ${list.length ? list.join(', ') : 'no timed main-thread work'} · untimed ${d(Math.max(0, gap - sum))}${asy.length ? ' · overlapping async (not this frame\'s time): ' + asy.join(', ') : ''}`);
    }
    return L;
  }
  function gtStageText() {
    const F = loadFor, S = F && F.st, go = GT.goAt || (S && S.since);
    if (!S || !go) return [];
    const r = (v) => (v ? (v >= go ? '+' : '') + ((v - go) / 1000).toFixed(2) + 's' : '-'), d = (v) => (v / 1000).toFixed(2) + 's';
    const rsx = typeof GLR === 'object' && GLR && GLR.resStats ? GLR.resStats() : null, tr = rsx && rsx.tr;
    // (the worst gap of each phase: the startup jobs that overlapped it, run on this thread or not: Codex on cfbf85f)
    const over = (a, b) => [...new Set(BootT.ev.filter(([, t0, t1]) => t0 < b && t1 > a && t1 - t0 > 1).map(([k]) => k.replace(/ \(asking\)| \(slice done\)/, '')))].slice(0, 5).join(', ');
    const sides = G && G.teams ? G.teams.map((t) => t.faction + (t.variant | 0)).join(' v ') : '?', AK = SpriteSheets.asked || {};
    const L = ['Responsiveness from page load (worst frame gaps over 50 ms by phase, times from Start Game):',
      '  ' + Object.entries(GT.resp || {}).map(([k, W]) => `${k}: ${W.length ? W.map(([g, t]) => Math.round(g) + ' ms at ' + r(t)).join(', ') : 'none'}`).join(' · '),
      ...Object.entries(GT.resp || {}).filter(([, W]) => W.length && W[0][0] > 250).map(([k, W]) => {
        const [g, a] = W[0], b = a + g, hbIn = (GT.hb || []).filter(([h0, hg]) => h0 < b && h0 + hg > a), hbMax = hbIn.reduce((m, [, hg]) => Math.max(m, hg), 0);
        const lf = (GT.life || []).filter(([, t]) => t >= a - 100 && t <= b + 100).map(([n, t]) => n + ' ' + r(t));
        const kind = hbMax >= g * 0.8 ? 'thread blocked (the timer stopped too, ' + Math.round(hbMax) + ' ms)' : 'frames held back while timers ran (longest timer gap ' + Math.round(hbMax) + ' ms)';
        const sx = SpriteSheets.doneAt ? (a - SpriteSheets.doneAt) / 1000 : null, sd = sx === null ? ' · sprite queue not settled' : ` · sprite queue settled ${Math.abs(sx).toFixed(2)} s ${sx >= 0 ? 'before it began' : 'after it began'}`;
        return `  worst ${k} gap ${Math.round(g)} ms at ${r(a)}: ${kind}; page events: ${lf.join(', ') || 'none'}; jobs: ${over(a, b) || 'none recorded'}${sd}`;
      }),
      `  page events: ${(GT.life || []).map(([n, t]) => n + ' ' + r(t)).join(', ') || 'none'}${GT.auto && GT.auto.byHand ? ` · AUTOSTART STOOD DOWN: Start Game came another way (${GT.goAtBy || 'unknown'}; the last map pick by ${GT.pickAtBy || 'unknown'}), so this run did not follow the autostart path` : ''}${G && G.mapId && GT.auto && G.mapId !== GT.auto.mapId ? ` · MAP MISMATCH: played ${G.mapId}, autostart was set for ${GT.auto.mapId}` : ''}${GT.auto ? ` · autostart: map picked ${r(GT.pickAt)} by ${GT.pickAtBy || '?'}, Start Game ${r(GT.goAt)} by ${GT.goAtBy || '?'} (set for ${(GT.auto.S / 1000).toFixed(0)} s after load${GT.auto.late ? ', ' + (GT.auto.late / 1000).toFixed(1) + ' s late: the map screen was not ready' : ''})` : ' · started by hand: navigation to Start Game ' + d(go)}`,
      `Sprite sheets asked for (same in both runs?): ${Object.entries(AK).map(([n, t]) => n + ' ' + r(t)).join(', ') || 'none'} · this battle's sides: ${sides} · sheet downloads ${/[?&]cold\b/.test(location.search) ? 'forced fresh (?cold)' : 'as cached'}`,
      'Loading stages (from Start Game):',
      `  battle made ${r(S.since)} (loading card starts) · sprites in ${r(S.sprites)} · crags in ${r(S.crags)} · ground in ${r(S.ground)} · everything in ${r(S.ready)}`];
    {   // Sprite cutting on its own (Codex, cf5d3e5): when the last cut finished, even after play opened, and the main thread it
        // took (the 'asking' slices: the createImageBitmap or canvas calls themselves) with the worst single slice.
      // (Codex, b8d614b: the finish comes from SpriteSheets itself, not the capped event list; a full list is flagged)
      // (Codex on the iPhone run of d76dd65: slices split at Start Game, before it the map screen's own preload; every sheet
      // on its own line; with ?spritecut=canvas the crops' parts; and whether each sheet came over the network or the cache)
      const AS = SpriteSheets.askStats, CS = SpriteSheets.cropStats, names = Object.keys(AS);
      let n = 0, pre = 0, post = 0, worst = 0, wName = '', wAt = 0, wN = 0;
      for (const k of names) for (const [t0, ms] of AS[k].list) { n++; if (t0 < go) pre += ms; else post += ms; if (ms > worst) { worst = ms; wName = k; wAt = t0; wN = 0; } }
      if (worst) wN = AS[wName].worstAt === wAt ? AS[wName].worstN : 0;
      const end = SpriteSheets.ready() ? SpriteSheets.doneAt : 0;
      if (n) {
        L.push(`  sprite cutting (${SPRITE_CUT || 'standard'}): ${n} slices, main thread asking ${d(pre)} before Start Game + ${d(post)} after, worst slice ${Math.round(worst)} ms (${wName} at ${r(wAt)}${wN ? ', ' + wN + ' sprites' : ''}), all sprites in ${end ? r(end) : 'not yet (still cutting when this card was made; the finish is added below when it comes)'}${end && F.endAt && end > F.endAt ? ' (after play opened)' : ''} (the loader's queue settled: a sheet that failed counts as settled)`);
        const rt = performance.getEntriesByType ? performance.getEntriesByType('resource') : [];
        for (const k of names) {
          const A = AS[k], C = CS[k], e = rt.filter((x) => /\/(sprites|normals)(-hd|-rm)?\//.test(x.name) && x.name.includes('/' + k + '.')), net = [...new Set(e.map((x) => new URL(x.name).pathname.split('/').filter(Boolean).slice(-2, -1)[0] + ' ' + (x.transferSize > 0 ? 'network' : x.transferSize === 0 && x.decodedBodySize > 0 ? 'cache' : 'unknown')))].join(', ') || 'no timing';   // (warm or cold: a cached sheet skips its download)
          const P = A.worstParts, wp = P ? ` (sprites ${P.from}-${P.to}: createImageBitmap ${P.cibN} calls ${Math.round(P.cib)} ms, canvas crops ${Math.round(P.crop)} ms, ${P.skipped} structure pictures skipped, unmeasured ${Math.round(P.rest)} ms)` : '';
          const wt = A.waitMax ? ` · waits between slices ${d(A.waitMs || 0)}, longest ${Math.round(A.waitMax)} ms at ${r(A.waitAt)} (${A.waitFrames} frames drawn in it)` : '';
          L.push(`    ${k} [${net}]${wt}: ${A.n} slices, ${d(A.ms)} (createImageBitmap ${A.cibN || 0} calls ${Math.round(A.cib || 0)} ms as asked${A.skipped ? ', ' + A.skipped + ' structure pictures left uncut' : ''}), worst ${Math.round(A.worst)} ms at ${r(A.worstAt)}${wp}` + (C ? ` · crops ${C.n}: canvases made ${d(C.alloc)}, drawImage ${d(C.draw)}, first 1-px draw of the sheet ${Math.round(C.touch)} ms (${C.touchN}; that call only, not a later decode), worst crop ${Math.round(C.max)} ms (${C.maxPart}) at ${r(C.maxAt)}, ${C.over50} over 50 ms` : ''));
        }
      }
      if (SPRITE_LAZY) { const Z = SpriteSheets.lazyStats; L.push(`  lazy cutting: ${Z.indexed} pictures indexed at load, ${Z.n} cut when first asked for (${d(Z.ms)} in all, worst ${Math.round(Z.max)} ms at ${r(Z.maxAt)}), all sheets in ${SpriteSheets.doneAt ? r(SpriteSheets.doneAt) : 'not yet'}`);
        // (Codex on 16e274b: what lazy holds (the decoded sheets and normal maps kept, plus the cuts made so far, at 4 bytes a pixel)
        // against what the eager loaders' cuts of every indexed picture would hold; and the cuts made once the battle was playable)
        const mb = (px) => (px * 4 / 1048576).toFixed(1) + ' MB', C = Z.cuts, P = GT.playAt || Infinity; let pn = 0, pm = 0, pa = 0;
        for (let i = 0; i < C.length; i += 2) if (C[i] >= P) { pn++; if (C[i + 1] > pm) { pm = C[i + 1]; pa = C[i]; } }
        L.push(`  lazy sprite pixels, estimated at 4 bytes a pixel (not the page's memory): sheets kept ${mb(Z.sheetPx)} + cuts ${mb(Z.cropPx)} (eager's cuts would be ${mb(Z.allPx)}) · cut after playable: ${pn}${pn ? `, worst ${Math.round(pm)} ms at ${r(pa)}` : ''}${C.length >= 4000 ? ' (list full)' : ''}`); }
      const UP = typeof GLR === 'object' && GLR && GLR.upStats;   // (each picture's first upload to the GPU, by kind: gl.js)
      if (UP && Object.keys(UP).length) L.push('  first uploads to the GPU: ' + Object.entries(UP).map(([k, U]) => `${k} ${U.n}, ${d(U.ms)}, worst ${Math.round(U.max)} ms at ${r(U.at)}`).join(' · '));
      if (BootT.lost) L.push(`  TIMING LIST FULL: ${BootT.lost} startup events past the 4,000 cap were not recorded, so slice counts and job times above are partial (the finish time is not)`);
    }
    if (tr) L.push(`  compressed ground: started ${r(tr.t0)}, sheets fetched ${r(tr.first)} to ${r(tr.last)} (${tr.fetchN} sheets, ${d(tr.fetch)} of fetching added up), compressedTexImage2D calls ${d(tr.up)} (JS call time, not GPU completion), all sheets in ${r(tr.built)}`,
      ...gtSheetLines(tr, r, d),
      `  ground marks: ${tr.marks0} at the start, ${rsx.folds || 0} folded in, workers started ${r(tr.workers)}, ${tr.ticks} frames and ${d(tr.tick)} of main thread on them, ground ready ${r(tr.ready)} (state now ${rsx.state}${rsx.folding ? ', ' + rsx.folding + ' folding' : ''})`);
    else L.push(`  compressed ground: not used (${G.ground && G.ground.baked ? 'baked pictures' : 'painted live'})`);
    L.push(`  waiting for smooth frames: ${F.nSlow} frames over 250 ms (${d(F.slowMs || 0)} in all); longest ${(F.gaps || []).map((g) => g[0].toFixed(0) + ' ms at ' + r(g[1])).join(', ')}`,
      ...gtTaskLines(r, d),
      `  loading ended ${r(F.endAt)} (${F.why || '?'}) · playable ${r(F.doneAt)}${F.hidAt ? ' · card gone ' + r(F.hidAt) : ''}`);
    if (performance.getEntriesByType) {
      const by = {};
      for (const e of performance.getEntriesByType('resource')) {
        if (e.startTime < go - 50) continue;
        const k = new URL(e.name, location.href).pathname.split('/').filter(Boolean)[0] || '/';
        const b = by[k] || (by[k] = { n: 0, a: Infinity, z: 0, kb: 0 }); b.n++; b.a = Math.min(b.a, e.startTime); b.z = Math.max(b.z, e.responseEnd); b.kb += (e.transferSize || e.encodedBodySize || 0) / 1024;
      }
      const ks = Object.keys(by).sort((x, y) => by[x].a - by[y].a);
      if (GT.pickAt && GT.pickAt < go) {   // (the map screen fetches the map's ground and crags while it is open: net.js Preload)
        const pre = {};
        for (const e of performance.getEntriesByType('resource')) { if (e.startTime < GT.pickAt - 50 || e.startTime >= go - 50) continue; const k = new URL(e.name, location.href).pathname.split('/').filter(Boolean)[0] || '/'; const b = pre[k] || (pre[k] = { n: 0, z: 0, kb: 0 }); b.n++; b.z = Math.max(b.z, e.responseEnd); b.kb += (e.transferSize || e.encodedBodySize || 0) / 1024; }
        L.push(`  map screen: map picked ${((GT.pickAt - go) / 1000).toFixed(2)}s before Start Game; fetched meanwhile: ` + (Object.keys(pre).map((k) => `${k} ${pre[k].n} files (${(pre[k].kb / 1024).toFixed(1)} MB, last done ${r(pre[k].z)})`).join(' · ') || 'nothing'));
      }
      if (ks.length) L.push('  downloads after Start Game: ' + ks.map((k) => `${k} ${by[k].n} files ${r(by[k].a)} to ${r(by[k].z)} (${(by[k].kb / 1024).toFixed(1)} MB)`).join(' · '));
    }
    return L;
  }
  function gtText() {
    const pc = (a, q) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };
    const f = (v) => (v == null ? 'n/a' : v.toFixed(1)), P = RM.groundPath() || {}, P0 = GT.atReady.path || {};
    const sh = P.sheets ? ` (sheets: ${P.sheets.baked} baked, ${P.sheets.cache} from this device's cache, ${P.sheets.made} ${/rgba/.test(P.ground) ? 'decoded' : 'compressed here'}, of ${P.sheets.of}${P.sheets.ms ? ', ' + P.sheets.ms + ' ms' : ''})` : '';
    const L = [`Red Horizon ground test · ${VERSION} · map ${G.mapId} · ${location.search || '(no switches)'}`,
      `${navigator.userAgent.replace(/^Mozilla\/5.0 /, '').slice(0, 110)}`,
      `sprite cutting: ${SPRITE_CUT || 'standard'} · window ${W}x${H} · devicePixelRatio ${window.devicePixelRatio} (drawn at ${DPR}) · zoom ${cam.z} · ${typeof GLR === 'object' && GLR && GLR.on ? 'WebGL' : 'Canvas'} · HD ground ${GK > 1 ? 'on' : 'off'} · HD sprites ${SpriteSheets.hd ? 'on' : 'off'}`,
      `Ground: ${P.ground || '?'}${P.dir ? ' from ' + P.dir : ''}${sh} · crags ${P.crags || '?'} (at playable: ${P0.ground || '?'}, crags ${P0.crags || '?'})`,
      `Time to a playable battle: ${GT.load ? GT.load.ms + ' ms' + (GT.load.full ? ' (gave up waiting)' : '') : '?'} · stand-in tiles on screen then: ${GT.atReady.missing}`];
    for (const fast of [false, true]) {
      const R = GT.rows.filter((r, i) => i > 0 && r.fast === fast), gaps = R.map((r) => r.gap);
      let streak = 0, worst = 0; for (const r of R) { if (r.miss) { streak += r.gap; worst = Math.max(worst, streak); } else streak = 0; }
      L.push(`${fast ? 'Fast pan, 2 screens/s' : 'Slow pan, 0.75 screens/s'} (${R.length} frames, ${(R.length / Math.max(0.001, gaps.reduce((a, b) => a + b, 0) / 1000)).toFixed(0)} fps): frame gap median ${f(pc(gaps, 0.5))}  p95 ${f(pc(gaps, 0.95))}  p99 ${f(pc(gaps, 0.99))}  worst ${f(Math.max(0, ...gaps))} ms · over 33 ms: ${gaps.filter((g) => g > 33.4).length}, over 50: ${gaps.filter((g) => g > 50).length}, over 100: ${gaps.filter((g) => g > 100).length}`,
        `  pop-in: ${R.filter((r) => r.miss).length} frames showed stand-in ground (most tiles at once ${Math.max(0, ...R.map((r) => r.miss))}, flat-colour ${R.filter((r) => r.blocky).length} frames, longest run ${worst.toFixed(0)} ms) · tiles painted ${R.reduce((a, r) => a + r.made, 0)} · ground main-thread ms p95 ${f(pc(R.map((r) => r.gms), 0.95))} worst ${f(Math.max(0, ...R.map((r) => r.gms)))}`);
    }
    L.push(`Peak JS memory: ${GT.peak ? GT.peak.toFixed(0) + ' MB' : 'n/a (this browser does not report it)'}`);
    L.push(...gtStageText());
    return L.join('\n');
  }
  // (Codex on 657be5e: a rematch in the same page, with real fighting. Once the card is closed a small "Test" button stays in the
  // corner for the rest of the page's life; play on, or quit and start another battle by hand, and it shows, for each battle
  // this page has opened: the slow frames since it began and, with ?spritecut=lazy, the pictures cut since then (and the worst)
  // and lazy's memory estimate.)
  function gtMini() {
    if (GT.mini) return;
    // (Codex on de3762c: only the battle in play is referred to, as M.g; each battle's entry holds numbers only, so this does
    // not keep an old battle alive. A frame gap counts only between two frames in a row that were both in play in the same
    // battle, so the step from loading to play, a pause, or a return to the page is never taken for a hitch.)
    const M = GT.mini = { battles: [], g: null, prev: 0 };
    document.addEventListener('visibilitychange', () => { M.prev = 0; });
    const tick = (now) => {
      const g = typeof G === 'object' ? G : null;
      if (g && g !== M.g) {
        const Z = SPRITE_LAZY ? SpriteSheets.lazyStats : null;
        M.g = g; M.prev = 0;
        M.battles.push({ map: g.mapId, at: now, cuts0: Z ? Z.cuts.length : 0, worst: 0, worstAt: 0, over100: 0, frames: 0 });
      }
      const B = M.battles[M.battles.length - 1];
      const ok = !!(B && g && g === M.g && !document.hidden && !g.paused && !(loadFor && loadFor.g === g && !loadFor.done));
      if (ok) {
        B.frames++;
        if (M.prev) { const gap = now - M.prev; if (gap > 100) B.over100++; if (gap > B.worst) { B.worst = gap; B.worstAt = now; } }
        M.prev = now;
      } else M.prev = 0;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const b = document.createElement('button'); b.textContent = 'Test';
    b.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:120;font:12px monospace;padding:6px 10px;min-height:36px;color:#fff;background:rgba(30,50,70,0.85);border:1px solid #8ab;border-radius:4px';
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) b.addEventListener(ev, (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (GT.miniEl) { GT.miniEl.remove(); GT.miniEl = null; return; }
      const Z = SPRITE_LAZY ? SpriteSheets.lazyStats : null, mb = (px) => (px * 4 / 1048576).toFixed(1) + ' MB', now = performance.now();
      const L = [`Red Horizon test, this page · ${VERSION} · ${location.search} · up ${((now - (GT.t0 || 0)) / 60000).toFixed(1)} min · ${M.battles.length} battle(s) opened in it`];
      M.battles.forEach((B, i) => {
        let line = `battle ${i + 1} (${B.map}${i ? '' : ', from the card closing'}): ${((((i + 1 < M.battles.length ? M.battles[i + 1].at : now) - B.at) / 60000)).toFixed(1)} min, ${B.frames} frames in play (loading, pauses and returns to the page not counted), ${B.over100} gaps over 100 ms, worst ${Math.round(B.worst)} ms${B.worst ? ` at ${((B.worstAt - B.at) / 1000).toFixed(1)}s in` : ''}`;
        if (Z) {
          const end = i + 1 < M.battles.length ? M.battles[i + 1].cuts0 : Z.cuts.length; let n = 0, w = 0, wa = 0;
          for (let j = B.cuts0; j < end; j += 2) { n++; if (Z.cuts[j + 1] > w) { w = Z.cuts[j + 1]; wa = Z.cuts[j]; } }
          line += ` · lazy cuts in it ${n}${n ? `, worst ${w.toFixed(1)} ms at ${((wa - B.at) / 1000).toFixed(1)}s in` : ''}`;
        }
        L.push(line);
      });
      if (Z) L.push(`lazy sprite pixels, estimated at 4 bytes a pixel (not the page's memory): sheets kept ${mb(Z.sheetPx)} + cuts ${mb(Z.cropPx)} (eager's cuts would be ${mb(Z.allPx)}) · ${Z.n} cut in all, worst ${Z.max.toFixed(1)} ms${Z.cuts.length >= 4000 ? ' · cut list full' : ''}`);
      const el = GT.miniEl = document.createElement('div'), txt = L.join('\n');
      el.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:120;font:12px/1.35 monospace;color:#e8f0ff;background:rgba(0,0,0,0.82);padding:6px 9px;border:1px solid #567;border-radius:4px;white-space:pre-wrap;max-width:96vw;overflow:auto;max-height:90vh';
      for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
      const pre = document.createElement('div'); pre.textContent = txt; el.append(pre);
      const cp = document.createElement('button'); cp.textContent = 'Copy results'; cp.style.cssText = 'margin:6px 6px 0 0;font:13px monospace;padding:8px 12px;min-height:40px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
      cp.addEventListener('click', (e) => { e.stopPropagation(); if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => { cp.textContent = 'Copied'; }, () => { cp.textContent = 'Copy failed: select the text'; }); });
      el.append(cp); document.body.append(el); window.__groundtestMini = txt;
    });
    document.body.append(b);
  }
  function gtShow() {
    const el = GT.el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:120;font:12px/1.35 monospace;color:#e8f0ff;background:rgba(0,0,0,0.82);padding:6px 9px;border:1px solid #567;border-radius:4px;white-space:pre-wrap;max-width:96vw;overflow:auto;max-height:90vh';
    for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
    let txt = gtText();
    const pre = document.createElement('div'); pre.textContent = txt; el.append(pre);
    if (!SpriteSheets.ready()) SpriteSheets.idle().then(() => {   // (still cutting when the card was made: its real finish, when it comes)
      const go = GT.goAt || (loadFor && loadFor.st && loadFor.st.since) || 0, at = SpriteSheets.doneAt;
      txt += `\nSprite cutting finished at +${((at - go) / 1000).toFixed(2)}s (after this card was made)`; pre.textContent = txt; window.__groundtest = txt; window.__groundtestSprites = at - go;
    });
    for (const [label, fn] of [['Copy results', (b) => { const done = () => { b.textContent = 'Copied'; }; if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, () => { b.textContent = 'Copy failed: select the text'; }); }], ['Close', () => { el.remove(); gtMini(); }]]) {
      const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'margin:6px 6px 0 0;font:13px monospace;padding:8px 12px;min-height:40px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(b); }); el.append(b);
    }
    document.body.append(el); window.__groundtest = txt;
    // (?cold: this load's own copies of the sheets out of the offline cache again, art.js SHEET_COLD)
    if (/[?&]cold\b/.test(location.search) && typeof caches !== 'undefined') caches.keys().then((ks) => ks.forEach((k) => caches.open(k).then((c) => c.keys().then((rq) => rq.forEach((q) => { if (/[?&]gt=\d/.test(q.url)) c.delete(q); }))))).catch(() => {});
  }
  function frame(now) {
    spriteMs = 0; spriteN = 0;   // (models.js: sprites made in this frame, for the match report)
    const realDt = (now - last) / 1000;
    let dt = Math.min(0.05, realDt);
    last = now;
    shakeAmp *= Math.exp(-dt * 6);
    if (MT && MT.late && MT.st === 'load' && !MT.ff && G && G.paused) G.paused = false;   // (the late motion test: paused from its start to its run-on but for the loading card, which only runs unpaused and holds the battle itself)
    const held = guard('loading', () => loading(now)) === true && !Net.role;
    if (MT) guard('mtest', () => mtTick(now));
    if (GT) guard('gtest', () => gtTick(now));
    guard('autoRes', () => autoRes(now, !!(G && !G.paused && !held && !G.over)));
    if (!(G && !G.paused && !held)) panT = now;   // (paused or loading: a held key does not pile up a leap for later)
    if (G && !G.paused && !held) {
      // Keyboard panning (PC controls, 2026-12-02): a steady speed on the screen (PAN_SPEED, screen pixels a second) at
      // every zoom, the same on a diagonal, and by the real time between frames, not the battle's step (capped at 0.05 s),
      // so a slow frame in a big battle no longer slows the camera. (Capped at 0.25 s: no leap after a stall.)
      panStep(now);
      clampCam();
      const total = dt;
      // Each part of a frame is guarded: an error is recorded with the match (Report.oops) and the
      // game carries on, instead of the loop stopping and the battle freezing on both phones.
      const u0 = performance.now();
      if (Replay.playing) guard('replay', () => Replay.step(dt));   // (a replay: its snapshots against its own clock)
      else if (Net.role === 'guest') guard('guest', () => Net.guestStep(dt));
      else guard('update', () => { if (G.spectate) { stepAcc += dt * ((G.speed || 1) - 1); G.selection.length = 0; } stepAcc += dt; if (MOTION) MOTION.steps = 0; while (stepAcc >= STEP) { stepAcc -= STEP; Smooth.keep(); update(STEP); if (MOTION) MOTION.steps++; } });
      guard('net', () => Net.hostTick(total));
      if (Replay.recording) guard('rec', () => Replay.tick());   // (this battle's replay: replay.js)
      if (G.spectate) guard('observer', () => Observer.tick());   // (the observer panel: replay.js)
      updMs = performance.now() - u0;
    }
    guard('beaten', beaten);
    const d0 = performance.now();
    // (A guest's copy glides on its own, net.js guestStep.)
    // A battle paused under the menu (and the one behind the start menu) does not change: it is drawn once and kept on the
    // screen until the menu closes, the screen changes size or the camera moves. Redrawn every frame with WebGL, it kept
    // the owner's iPhone's graphics busy and the menus slow to answer.
    // The start menu is a screen of its own (owner, 2026-11-24: "dont have the battle drawn in the background"): the
    // battle made behind it is not drawn at all until a game starts.
    const offstage = !!(G && !ui.menu.hidden && ui.menu.dataset.mode === 'start');
    const still = offstage || !!(G && G.paused && !Net.role && !ui.menu.hidden), key = still && !offstage ? `${W}x${H}x${DPR}:${cam.x},${cam.y},${cam.z}` : null;
    if (offstage || (still && stillKey === key)) { /* (the last frame stays on the screen, or none under the start menu) */ }
    else try { if (G && Net.role !== 'guest' && !G.paused) guard('smooth', () => (NETSIM ? netsimApply(now) : Smooth.apply(stepAcc / STEP))); guard('draw', draw); if (MOTION) guard('motion', () => motionRow(now, realDt, performance.now() - d0)); } finally { Smooth.restore(); if (NETSIM) netsimRestore(); }
    stillKey = key;
    // The loading screen (index.html) goes once the start menu answers: the battle behind it drawn, then 20 frames in a
    // row that came on time, so the first taps are not lost to the startup work.
    if (splashEl) {
      splashOk = (G || now > 4000) && now - splashLast < 120 ? splashOk + 1 : 0;   // (no battle behind the menu: no wait for one)
      splashLast = now;
      if (splashOk >= 20) { const s = splashEl; splashEl = null; s.classList.add('gone'); setTimeout(() => s.remove(), 400); }
    }
    const d1 = performance.now();
    if (!still) {   // (hidden under the menu: the sidebar and radar wait until it closes)
      guard('sidebar', () => updateSidebar(1 / 60));
      guard('radar', () => drawRadar(1 / 60));
    }
    guard('chat', Chat.tick);
    if (!isTouch) guard('cursor', hoverCursor);
    if (PC_PROTO) guard('probe', () => pcProbe(now));
    guard('cameos', warmCameos);
    if (G && !G.paused) guard('sprites', () => warmSprites(2, ...Object.values(s2w(W / 2, H / 2))));
    if (G) {   // how smoothly this device runs the battle (Report: stats.frames); paused and loading frames too (freezes)
      const jump = Math.abs(cam.x - camWas.x) > W / cam.z / 2 || Math.abs(cam.y - camWas.y) > H / cam.z / 2;
      if (DIAG.on) DIAG.frame(now, updMs, d1 - d0, performance.now() - d1, G.paused ? 'pause' : held || (loadFor && loadFor.g === G && !loadFor.done) ? 'load' : null);
      Report.noteFrame(now, updMs, d1 - d0, jump, performance.now() - d1, G.paused ? 'pause' : held || (loadFor && loadFor.g === G && !loadFor.done) ? 'load' : null, loadFor && loadFor.g === G && loadFor.done && loadFor.t);
    }
    camWas.x = cam.x; camWas.y = cam.y; updMs = 0;
  }
  // A team game where this side is beaten (no production left) but an ally fights on: a card offers
  // the debrief now (a loss) or staying to watch with the whole map shown (then the alliance's result).
  let beatenEl = null;
  function beaten() {
    const on = !!(G && !G.over && !G.spectate && G.teams.length > 2 && G.teams[G.me] && G.teams[G.me].out);
    if (on && G.watching) {
      if (G.seen === G.fog[G.me]) { G.seen = new Uint8Array(NCELLS).fill(1); G.shroudDirty = true; radarWas = null; }   // own copy: allies' sight stays theirs
    }
    if (!beatenEl) {
      if (!on) return;
      beatenEl = document.createElement('div'); beatenEl.id = 'beaten'; beatenEl.className = 'nw-wrap';
      beatenEl.innerHTML = '<div class="nw-card" role="alert"><p class="nw-title">You have been defeated</p>'
        + '<p class="nw-sub">Your ally fights on. Watch the rest of the battle with the whole map shown: if your ally wins, you win too.</p>'
        + '<button type="button" class="pf-btn" data-b="watch">Keep watching</button> <button type="button" class="pf-btn" data-b="debrief">Debrief (a loss)</button></div>';
      beatenEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-b]');
        if (!b || !G || G.over) return;
        if (b.dataset.b === 'watch') { G.watching = true; if (Net.role) Net.watch(); eva('Watching the battle'); }
        else if (Net.role) Net.surrender('out');
        else endBattle(otherAlly(G.me), 'out');
        beatenEl.hidden = true;
      });
      document.body.append(beatenEl);
    }
    beatenEl.hidden = !on || !!G.watching;
  }
  // The sidebar's pictures of everything this side could build are drawn a few at a time in the first seconds of
  // a battle (art.js cameoURL keeps them): drawn only when they first appear, a new building that unlocks several
  // items at once stalled a frame for a third of a second on a phone.
  let warmAt = 0;
  function warmCameos() {
    if (!G || G.paused || performance.now() < warmAt) return;
    warmAt = performance.now() + 200;
    const team = G.teams[G.me];
    if (!team) return;
    const types = Object.keys(POWERS).map((k) => 'pw:' + k).concat(Object.keys(BUILD_DEFS), Object.keys(UNIT_DEFS))
      .filter((k) => k.startsWith('pw:') || defOf(k).factions.includes(team.faction));
    const k = types.find((t) => !cameoCache.has(t + team.faction + (team.variant | 0)));
    if (k) cameoURL(k, team.faction, team.variant);
    else warmAt = performance.now() + 5000;
  }
  function guard(where, fn) {
    if (BootT.on && GT && GT.st === 'wait') { const t = performance.now(); try { return fn(); } catch (e) { Report.oops(where, e); } finally { const d = performance.now() - t, F = GT.parts || (GT.parts = {}); F[where] = (F[where] || 0) + d; if (d > 30) { BootT.add('frame: ' + where, t); if (where === 'draw') { let at = t; for (const k in drawParts) if (k[0] !== 'n' && drawParts[k] > 10) { BootT.add('draw/' + k, at, at + drawParts[k]); at += drawParts[k]; } } } } }   // (a long draw split by art.js drawParts: gnd, gpu, bld, list...)   // (#groundtest: the loading frames' parts)
    try { return fn(); } catch (e) { Report.oops(where, e); }
  }
  // The next frame is asked for first, so nothing that goes wrong in this one can stop the loop.
  // 30 or 60 fps on phones and iPads (owner, 2026-11-28: "lets make a toggle for 30 or 60fps not the hybrid we have now
  // and make 30fps the default"; replaced the smart 30/60 of 2026-11-22, which went to 60 at every touch, so a played
  // battle ran near 60 and the phones got hot). At 30, while a battle runs every other frame is skipped whole: the battle
  // steps 30 times a second anyway (STEP), so only the in-between frames go. Menus, pause and loading are not affected.
  // Computers always draw every frame. The menu's "Frame rate" (localStorage rh-full60 '1' for 60) switches it.
  let full60 = false, lastFrame = 0;
  try { full60 = localStorage.getItem('rh-full60') === '1'; } catch (_) {}
  // The motion test sets the mode itself, whatever was saved (not saved): #motiontest-60 the 60 fps mode, every other
  // #motiontest link the default 30. (Only phones and tablets skip frames; a computer draws every frame either way.)
  if (MT) full60 = /[?&#]motiontest-60\b/.test(location.search + location.hash);
  const fpsMode = () => (full60 ? '60' : '30') + ' fps mode' + (MT ? ' (set by the link; saved setting and diagnostics 30/60 flags ignored)' : '')
    + (DIAG.flags.fps30 || DIAG.flags.fps60 ? ` · saved diagnostics flag ${DIAG.flags.fps30 ? '30 FPS cap' : '60 FPS'} overridden` : '')
    + (touchScr ? ' · in effect: this is a touch screen' : ' · not in effect: a computer draws every frame in either mode');
  // skipWhy: what made the game skip this frame (the motion test's card counts them).
  let skipWhy = null;
  function skipFrame(now) {
    skipWhy = null;
    if (!MT) {   // (the motion test: only its link's mode counts, not diag.js's saved 30 / 60 flags)
      if (DIAG.flags.fps30 && !document.hidden) { skipWhy = now - lastFrame < 29 ? 'diag 30 FPS cap' : null; return !!skipWhy; }   // (diag.js: 30 everywhere)
      if (DIAG.flags.fps60) return false;
    }
    if (!touchScr || full60 || !G || G.paused || G.over || document.hidden) return false;
    skipWhy = now - lastFrame < 29 ? '30 fps mode' : null;   // a 60 Hz screen draws every 2nd frame, a 120 Hz one every 4th: 30 either way
    return !!skipWhy;
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const skip = skipFrame(now);
    if (MT && MT.cad) { const c = MT.cad; if (c.last) c.gaps.push(now - c.last); c.last = now; if (skip) { c.skipped++; c.why[skipWhy] = (c.why[skipWhy] || 0) + 1; } else c.drawn++; }
    if (skip) return;
    lastFrame = now; frame(now);
  }

  layout();
  startGame();
  showMenu('start');
  requestAnimationFrame(loop);

  // Hook for automated tests.
  // viewSide(side): show and command the other side from here on (tests; the guest's view in PvP).
  const viewSide = (side) => {
    setViewer(side); endPlace();
    radarWas = null; cameoSig = { L: '', R: '' }; selSig = ''; lastCredits = null;
    ui.sidebar.dataset.faction = G.teams[side].faction;
    const b = G.entities.find((e) => e.team === side && e.type === 'cy') || buildingsOf(side)[0];
    if (b) centerOn(b.x, b.y);
  };
  // diag.js stress test: AI against AI on a map, a fixed seed, the menu closed.
  const diagStart = (map, seed) => { Net.leave(); if (mission) Report.quit(); mapId = map; startGame(seed, [{ faction: 'allies', ally: 0, ai: true, diff: 'normal' }, { faction: 'soviets', ally: 1, ai: true, diff: 'normal' }], true); G.seen = new Uint8Array(NCELLS).fill(1); Sound.newMatch(); hideMenu(); };
  window.__ps = { set mapId(v) { mapId = v; }, diagStart, get mission() { return mission; }, get G() { return G; }, update, cam, startGame, resolveTap, get panPref() { return panPref; }, get edgeOn() { return edgeOn; }, pix: PIX, cursorName: () => Object.keys(cursorCss).find((k) => cursorCss[k] === canvas.style.cursor) || '', viewSide, startProduction, placeStructure, aiFindSpot, canPlace, commandMove, commandHunt, commandGuard, commandStop, tap, layout, syncMenu: () => syncMenuChoices() };

  // Version on the menu, and the What's New page with every release.
  // The menu names the latest update, and What's New stands out until this version's notes have
  // been opened on this phone (remembered only on the phone).
  let newsSeen = null;
  try { newsSeen = localStorage.getItem('ps-news-seen'); } catch (_) {}
  const showNews = () => $('newsBtn').classList.toggle('has-news', newsSeen !== VERSION);
  const openNews = () => {
    News.open();
    newsSeen = VERSION;
    try { localStorage.setItem('ps-news-seen', VERSION); } catch (_) {}
    showNews();
  };
  const tag = $('versionTag'), latest = document.createElement('button');
  tag.textContent = `Version ${VERSION}`;
  latest.type = 'button'; latest.className = 'version-new'; latest.textContent = `New: ${RELEASES[0].title}`;
  latest.addEventListener('click', openNews);
  tag.append(document.createElement('br'), latest);
  $('newsBtn').addEventListener('click', openNews);
  showNews();
  $('boardBtn').addEventListener('click', () => Leaderboard.open());
  // The community website (community/): beside the game where the game is served from the web (GitHub Pages, Cloudflare
  // Pages), else the public copy (the Windows and Mac apps, the claude.ai artifact). Opens in a new tab or the system
  // browser (desktop/main.js), so a battle in progress is not left.
  $('communityBtn').addEventListener('click', () => {
    const hosted = /^https?:$/.test(location.protocol) && /(\.github\.io|\.pages\.dev|^localhost|^127\.)/.test(location.hostname);
    const a = document.createElement('a');
    a.href = hosted ? new URL('community/', location.href).href : 'https://trdaniels90.github.io/mobile-rts/community/';
    a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  });
  $('replaysBtn').addEventListener('click', () => Replay.open());
  // Links from the community site (community/index.html, replays.html): ?watch=CODE watches a live online battle on the
  // game server (a spectator's place, as Watch on Play online), ?replay=<id> plays a saved replay. The two are taken out
  // of the address at once, so a reload goes to the menu.
  (() => {
    const q = new URLSearchParams(location.search), w = q.get('watch'), r = q.get('replay');
    if (!w && !r) return;
    q.delete('watch'); q.delete('replay');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (_) {}
    setTimeout(() => {
      if (w) { Online.open(faction); Net.join(w, true, true); }
      else if (/^[0-9a-f-]{36}$/i.test(r)) { Replay.open(); Replay.watch({ id: r.toLowerCase() }); }
    }, 300);
  })();
  // Share screenshot (share.js): the battlefield as it is now, without the sidebar or the menu, to the community gallery.
  // The battle is drawn anew and copied at once, as the WebGL layer (#gl) keeps no picture between frames.
  let shareBlob = null, shareUrl = null, shareBusy = false;
  const shareMap = () => { try { const m = MAPS[G.mapId]; return m ? m.name : 'A map I made'; } catch (_) { return null; } };
  function syncShare(msg) {
    const ok = Account.signedIn && !!Account.name;
    $('shareSend').hidden = !ok; $('shareCapRow').hidden = !ok;
    $('shareSignIn').hidden = ok;
    $('shareSignIn').textContent = Account.signedIn ? 'Choose a name in Profile' : 'Sign in with Profile';
    $('shareSend').disabled = !shareBlob || shareBusy;
    $('shareNote').innerHTML = msg || (!Account.signedIn ? 'Sign in to share it: it goes to the gallery on the community site under your commander name.'
      : !Account.name ? 'Choose a commander name in Profile first: your screenshot carries it.'
      : !shareBlob ? 'Getting the picture ready…'
      : Account.owner ? 'Shared as ' + esc(Account.name) + '. Yours show in the gallery at once.'
      : 'Shared as ' + esc(Account.name) + '. It shows in the gallery once it has been checked.');
  }
  $('shareShotBtn').addEventListener('click', () => {
    let shot = null;
    try {
      draw();   // (frame() keeps the last picture while the battle is paused under the menu: draw it anew)
      const gl = document.getElementById('gl');
      shot = ShareShot.grab([gl && !gl.style.display ? gl : null, canvas].filter(Boolean));
    } catch (e) { shot = null; }
    shareBlob = null; shareBusy = false; $('shareImg').removeAttribute('src'); $('shareCap').value = '';
    menuView('share'); syncShare(shot ? null : 'The picture could not be taken.');
    if (!shot) return;
    ShareShot.jpeg(shot).then((b) => {
      if (!b) { syncShare('The picture could not be made small enough.'); return; }
      shareBlob = b; if (shareUrl) URL.revokeObjectURL(shareUrl); shareUrl = URL.createObjectURL(b);
      $('shareImg').src = shareUrl; syncShare();
    });
  });
  $('shareSignIn').addEventListener('click', () => Profile.open());
  Account.onChange(() => { if (ui.menu.dataset.view === 'share') syncShare(); });
  $('shareSend').addEventListener('click', async () => {
    if (!shareBlob || shareBusy) return;
    shareBusy = true; syncShare('Sending…');
    const r = await ShareShot.send(shareBlob, $('shareCap').value.trim(), shareMap());
    shareBusy = false;
    if (r === 'ok') { shareBlob = null; syncShare((Account.owner ? 'Shared! It is in the gallery now: ' : 'Shared! It shows in the gallery once it has been checked: ')
      + '<a href="' + ShareShot.GALLERY + '" target="_blank" rel="noopener">see the gallery</a>.'); return; }
    syncShare(r === 'too many' ? 'That is 5 today: share more tomorrow.' : r === 'offline' ? 'No connection. Try again when you are online.'
      : r === 'signed out' ? 'Your sign-in has run out: sign in again with Profile.' : r === 'no name' ? 'Choose a commander name in Profile first.'
      : 'It could not be sent. Try again in a moment.');
  });
  // The Profile button carries the commander's name once signed in.
  const profileLabel = () => { $('profileBtn').textContent = Account.name || 'Profile'; };
  $('profileBtn').addEventListener('click', () => Profile.open());
  Account.onChange(profileLabel);
  profileLabel();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // Installed on a phone, the game can stay open in the background for days: whenever it comes
    // back to the front (and every ten minutes), look for a newer version and offer a restart
    // from the menu, never in the middle of a battle.
    const checkUpdate = () => fetch('src/version.js', { cache: 'no-store' }).then((r) => r.text()).then((t) => {
      const m = t.match(/\{ v: '([^']+)'/);   // the newest release is listed first
      if (m && m[1] !== VERSION) $('updateBtn').hidden = false;
    }).catch(() => {});
    $('updateBtn').addEventListener('click', () => location.reload());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
    setInterval(checkUpdate, 10 * 60 * 1000);
    checkUpdate();
  }
})();
