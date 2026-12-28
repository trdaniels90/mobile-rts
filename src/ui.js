'use strict';
// Rendering, input, sidebar and menus.
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const radar = $('radar'), rctx = radar.getContext('2d');
  const view = mkCanvas(64, 64), vctx = view.getContext('2d');
  const softCv = {};   // (draw's soft layers for WebGL: the edge's haze and mist)
  // One pixel per cell: remade when a battle is on a map of another size (afterNewWorld).
  let shroudCanvas, sctx, shroudImg, miniTerrain, mtctx, fogCur, fogVal, fogAim, fogRate, fogAt = 0; const fogFor = { g: null, s: null };   // (dynamic fog: fogCur the darkness per cell as drawn now (fogVal exactly), fading to fogAim at fogRate per second)
  const mapPictures = () => {
    if (shroudCanvas && shroudCanvas.width === MAP) return;
    shroudCanvas = mkCanvas(MAP, MAP); sctx = shroudCanvas.getContext('2d'); shroudImg = sctx.createImageData(MAP, MAP);
    fogCur = new Uint8Array(MAP * MAP).fill(255); fogVal = new Float32Array(MAP * MAP).fill(255); fogAim = new Uint8Array(MAP * MAP).fill(255); fogRate = new Float32Array(MAP * MAP);
    miniTerrain = mkCanvas(MAP, MAP); mtctx = miniTerrain.getContext('2d');
  };
  mapPictures();
  const ui = {
    sidebar: $('sidebar'), credits: $('credits'), genBtn: $('genBtn'), powerBar: $('powerBar'), topstrip: $('topstrip'),
    stripL: $('stripL'), stripR: $('stripR'), tabBar: $('tabBar'), tabGrid: $('tabGrid'), powerRow: $('powerRow'), strips: document.querySelector('.sb-strips'),
    autoBtn: $('autoBtn'), allyBtn: $('allyBtn'), giveBtn: $('giveBtn'), returnBtn: $('returnBtn'), autoLabel: document.querySelector('#autoBtn small'), menuBtn: $('menuBtn'), clock: $('clock'),
    eva: $('eva'), selbar: $('selbar'), selName: $('selName'), selHp: $('selHp'), selBtns: $('selBtns'),
    repairBtn: $('repairBtn'), sellBtn: $('sellBtn'), modeTag: $('modeTag'), fixBar: $('fixBar'),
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
  // x, y: a combat alert's spot (world.js say, or the host's 'e' event online): kept for Jump to alert (keys.js 'alert').
  // Voice priorities (audio.js playClip): 3 the end of the battle and a charge on our base; 2 losses and trouble; 0 the
  // queue's "Training" / "Building"; 1 everything else. Base / Forces under attack come from alerts.js with 3 and 2.
  const EVA_PRI = { 'mission accomplished': 3, 'mission failed': 3, 'explosive charge planted on our base': 3, 'unit lost': 2, 'structure lost': 2,
    'low power': 2, 'radar offline': 2, 'enemy defeated': 2, 'ally defeated': 2, training: 0, building: 0 };
  function eva(msg, x, y) {
    // A short sound in place of a line (world.js readyCue: a routine unit off the line). Older copies say nothing for it
    // and still chime (the 'ready' test below).
    if (msg.startsWith('cue:')) { Sound.play(msg.slice(4)); return; }
    // The attack warnings are this device's own now (alerts.js): an older host or server still sends its lines; dropped.
    if (/^(our base is|ore truck) under attack$/i.test(msg)) return;
    if (x != null && y != null && G) noteAlert(msg, x, y);
    Sound.say(msg, { pri: EVA_PRI[msg.toLowerCase()] ?? 1 });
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
  // Combat alerts (Jump to alert, J by default): the newest first in G.alertLog (plain data: kept in a save), at most
  // ALERT_KEEP. The first press goes to the newest, each press within ALERT_STEP_MS steps back to an older one (then round
  // again); a new alert or a pause starts again from the newest.
  const ALERT_KEEP = 5, ALERT_STEP_MS = 10000;
  let alertStep = -1, alertJT = 0, alertL = null;
  function noteAlert(msg, x, y) {
    const l = G.alertLog || (G.alertLog = []);
    l.unshift({ x, y, t: G.t, msg });
    if (l.length > ALERT_KEEP) l.length = ALERT_KEEP;
    alertStep = -1;
  }
  function jumpAlert() {
    // Attack incidents first (alerts.js: Base / Forces under attack, the newest, then each press the next); with none
    // going on, the other located alerts as before (Unit lost, Structure lost, a charge planted).
    const inc = Alerts.next();
    if (inc) { goAlert(inc); return; }
    const l = G.alertLog || [];
    if (!l.length) { evaCalm('No combat alerts', 3); return; }
    const now = performance.now();
    if (alertL !== l) { alertL = l; alertStep = -1; }   // (a new or continued battle has its own list: from the newest)
    alertStep = alertStep < 0 || now - alertJT > ALERT_STEP_MS ? 0 : (alertStep + 1) % l.length;
    alertJT = now;
    centerOn(l[alertStep].x, l[alertStep].y);
  }
  // ---- Attack alerts (alerts.js holds the incidents) ----
  // Heard and on the radar only (owner, 2026-12-17: "i dont want alert text at the top of the screen just audio and the radar
  // ping"): no lines or arrows on the battlefield. A ping on the radar (drawRadar) per incident; J or a press on a ping goes
  // there, and the one gone to flashes for SEL_FLASH ms on the radar and on the battlefield (drawAlertRings).
  const alertsOn = () => !!(G && !G.over && !G.spectate && !G.editing && !(typeof Replay === 'object' && Replay.playing) && G.teams[G.me]);
  const SEL_FLASH = 1600;
  function goAlert(inc) {
    Alerts.pick(inc);
    centerOn(inc.x, inc.y);
  }
  function alertSay(msg, pri) {
    if (Sound.speaking >= pri) return false;   // a line as important is speaking: try again in a moment (alerts.js GAP)
    Sound.say(msg, { pri, alert: true });
    return true;
  }
  function alertUi() {
    Alerts.tick({ me: G ? G.me : 0, on: alertsOn(), say: alertSay });
  }
  // On the radar (both shapes): pt(x, y) -> radar pixels. Rings spread from each incident going on; a dim dot marks one that
  // has gone quiet (still in J's cycle); the one just gone to gets a bright square.
  function drawAlertPings(g, pt, bs) {
    if (!alertsOn()) return;
    const now = performance.now(), sel = Alerts.selected;
    for (const inc of Alerts.list) {
      const [x, y] = pt(inc.x, inc.y), on = Alerts.active(inc), col = inc.kind === 'base' ? '255,70,50' : '255,190,40';
      g.save();
      if (on) {
        for (let r = 0; r < 2; r++) {
          const k = ((now - inc.seenAt) / 1100 + r * 0.5) % 1;
          g.strokeStyle = `rgba(${col},${(1 - k) * 0.95})`; g.lineWidth = Math.max(1, 1.5 * bs);
          g.beginPath(); g.arc(x, y, (3 + k * 11) * bs, 0, 7); g.stroke();
        }
      }
      g.fillStyle = `rgba(${col},${on ? 1 : 0.5})`; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = Math.max(1, bs * 0.6);
      g.beginPath(); g.moveTo(x, y - 3.2 * bs); g.lineTo(x + 3.2 * bs, y); g.lineTo(x, y + 3.2 * bs); g.lineTo(x - 3.2 * bs, y); g.closePath(); g.fill(); g.stroke();
      if (sel && sel.id === inc.id && now - sel.at < SEL_FLASH) {
        g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1, 1.5 * bs);
        const r = (7 + 3 * Math.sin((now - sel.at) / 90)) * bs; g.strokeRect(x - r, y - r, 2 * r, 2 * r);
      }
      g.restore();
    }
  }
  // On the battlefield (the view's pixels, proj: world -> view): only a white ring on the incident just gone to (J or a ping).
  function drawAlertRings(v, proj) {
    const sel = Alerts.selected, now = performance.now();
    if (!alertsOn() || !sel || now - sel.at >= SEL_FLASH) return;
    const inc = Alerts.list.find((i) => i.id === sel.id);
    if (!inc) return;
    const [x, y] = proj(inc.x, inc.y), r = 30 + 6 * Math.sin((now - sel.at) / 120);
    v.save(); v.lineWidth = 2.5; v.strokeStyle = 'rgba(255,255,255,0.95)';
    v.beginPath(); v.ellipse(x, y, r, r * 0.6, 0, 0, 7); v.stroke(); v.restore();
  }
  hooks.gameOver = (won) => {
    const rp = Replay.finish();   // (the recording, kept for Save replay)
    const how = G.over.how;
    if (how === 'pt') Report.quit(); else Report.end(won);   // (a playtest battle ended early: reported as quit, see endPtBtn)
    if (mission) { SaveGame.clear(); mission = false; }
    const vs = online;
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
        difficulty: vs && vs.spec ? 'Watched online · ' + G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.name || (t.isAI ? 'Computer' : 'Commander')).join(' & ') + ' won' : vs ? 'Online vs ' + vs.opponent + ending : G.spectate ? 'AI vs AI · ' + FACTIONS[G.teams.find((t) => t.ally === G.over.winner).faction].name + ' won' : DIFFICULTY[diffKey].label + (how === 'pt' ? ' · ended early for the playtest' : ''),
        title: how === 'pt' ? 'Battle ended (playtest)' : null,
        // a win against the computer goes on the leaderboard: a 1 v 1 skirmish, or two-player online co-op (its own
        // board, scored as a team; three-player co-op has none yet)
        extra: box,
        // same side and difficulty; online, back to the lobby page
        onRematch: vs ? () => { Net.rematch(); startGame(); showMenu('start'); Online.open(faction); } : G.spectate ? () => { endPlace(); startWatch(); hideMenu(); } : () => { endPlace(); startMission(); hideMenu(); },
        onNew: () => { if (vs) { Net.leave(); startGame(); } showMenu('start'); },
      });
      if (how !== 'pt') Sound.say(won ? 'Mission accomplished' : 'Mission failed', { pri: 3 });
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
  let radarFresh = false;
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
    const rr = radarBox();
    // Resizing a canvas wipes it: in a busy battle the automatic resolution (below) steps down and the radar went black until
    // its next redraw (most of a second on a struggling phone). Only resize when the size changes, and keep the picture.
    const rw = Math.max(1, Math.round(rr.width * DPR)), rh = Math.max(1, Math.round(rr.height * DPR));
    // (not while folded away, setFold, or with no room: on computers both sides of the content box must be 2 px or more)
    const radarHasRoom = rr.width >= 2 && (isTouch || rr.height >= 2);
    if (radarHasRoom && (rw !== radar.width || rh !== radar.height)) {
      let old = null;
      if (radar.width > 1 && radar.height > 1) { old = mkCanvas(radar.width, radar.height); old.getContext('2d').drawImage(radar, 0, 0); }
      radar.width = rw; radar.height = rh;
      if (old) { rctx.imageSmoothingEnabled = true; rctx.drawImage(old, 0, 0, rw, rh); }
      radarFresh = !isTouch;
    }
    clampCam();
    // Computers: a new backing size (the automatic resolution, a window or scaling change) is redrawn from the new geometry at
    // once, before the next paint, so the stretched copy above is never seen and markers never jump. The 0.2 s rhythm restarts.
    if (radarFresh && G) { radarFresh = false; radarT = 0; drawRadar(0); }
  }
  window.addEventListener('resize', layout);
  // Computers: a change of scale alone (the window moved to a monitor with other scaling) need not fire 'resize'. Watch the
  // screen's resolution itself, re-armed at each new value; layout() applies the usual cap and automatic resolution step.
  if (!isTouch && typeof matchMedia === 'function') (function watchDpr() {
    const mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const on = () => { mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on); watchDpr(); layout(); };
    if (mq.addEventListener) mq.addEventListener('change', on); else mq.addListener(on);
  })();
  // The radar's drawable box in CSS px. Computers: the content box (inside its frame), which the canvas's pixels fill, so drawing
  // and clicks share one mapping. Touch screens keep the border box as before.
  function radarBox() {
    const r = radar.getBoundingClientRect();
    if (isTouch) return { left: r.left, top: r.top, width: r.width, height: r.height };
    const cs = getComputedStyle(radar), bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    return { left: r.left + bl, top: r.top + bt, width: r.width - bl - (parseFloat(cs.borderRightWidth) || 0), height: r.height - bt - (parseFloat(cs.borderBottomWidth) || 0) };
  }
  // Backing px per CSS px of the radar canvas as it is (the game's resolution steps change it).
  const radarBS = () => { const w = radarBox().width; return w > 0 ? radar.width / w : DPR; };
  // A pointer on the radar to the world. Computers: from the content box's CSS px to the canvas's backing px, then the same
  // mapping the drawing uses (radar.width x radar.height). Touch screens: the border box in CSS px, as before.
  function radarAt(e) {
    const r = radarBox();
    if (isTouch) return radarWorld(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    if (r.width < 2 || r.height < 2) return null;   // (no room: the radar collapsed, e.g. in the middle of a drag; nothing happens)
    return radarWorld((e.clientX - r.left) * radar.width / r.width, (e.clientY - r.top) * radar.height / r.height, radar.width, radar.height);
  }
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
  let resHeld = false, resPrev = 0, resLite = false;   // (diag.js frame benchmark: the full resolution held while it measures, __ps.holdRes; the step before it, put back after; and gl.js's own steps, the lighter light and the HD frame's step down, held with the light full)
  function autoRes(now, running) {
    const gap = now - autoPrev; autoPrev = now;
    if (resHeld) return;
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
  function zMinOld() {
    if (isTouch || (G && G.editing)) return Z_MIN_TOUCH;   // (the map editor keeps the full range on a computer too)
    let z = snapIn(Z_MAX, Z_MIN_TOUCH);
    for (let i = 0; i < PC_WHEEL_OUT; i++) z = snapIn(z - wheelStep(z), Z_MIN_TOUCH);
    return z;
  }
  // PC wide view (TEST CANDIDATE, owner 2026-12-15, item 10 of the PC list; docs/NOTES.md "PC wide view"): on a computer with HD
  // graphics on, the zoom goes out past the old widest (zMinOld: z 2 at DPR 1 and 1.5) to three stops at 15, 25 and 35% farther
  // (z 1.74, 1.60, 1.48 there), fractional: the HD frame is drawn at up to 4x and scaled to the screen, so no whole-pixel snap is
  // needed there. A battle starts at the 25% stop. From the old widest in, the zoom and its steps are as before. Options "Wide view"
  // (rh-wide '0') gives the previous view back. Phones, tablets, the map editor and HD off: unchanged.
  const WIDE_STOPS = [1 / 1.35, 1 / 1.25, 1 / 1.15], WIDE_START = 1;   // (35, 25, 15% farther; the start: 25%)
  let wideView = true;
  try { wideView = localStorage.getItem('rh-wide') !== '0'; } catch (_) {}
  const wideOn = () => !isTouch && wideView && typeof HD !== 'undefined' && HD.on && !(G && G.editing);
  function zMin() { const o = zMinOld(); return wideOn() ? o * WIDE_STOPS[0] : o; }
  function snapZ(z) {
    if (wideOn()) { const o = zMinOld(); if (z < o - 1e-6) return Math.max(o * WIDE_STOPS[0], z); }   // (below the old widest: as asked, no snap)
    return snapIn(z, zMin());
  }
  // One wheel notch: dir 1 in, -1 out. In the wide range it moves between the stops (and the old widest).
  function wheelZ(z, dir) {
    if (!wideOn()) return snapZ(z + dir * wheelStep(z));
    const o = zMinOld(), stops = WIDE_STOPS.map((k) => o * k).concat([o]), eps = 1e-4;
    if (dir < 0 && z <= o + eps) { const lower = stops.filter((v) => v < z - eps); return lower.length ? lower[lower.length - 1] : stops[0]; }
    if (dir > 0 && z < o - eps) return stops.find((v) => v > z + eps);
    const n = snapZ(z + dir * wheelStep(z));
    return dir < 0 ? Math.max(o, n) : n;   // (from above the old widest, a notch out stops there first)
  }
  const wideStart = () => zMinOld() * WIDE_STOPS[WIDE_START];
  const EDGE_KEEP = 8;
  const EDGE_TRY = (/[?&]edge=(dark|clamp|both)\b/.exec(location.search) || [])[1] || '';

  function clampCam() {
    cam.z = snapZ(cam.z);
    // cam.x, cam.y: the top left of the screen on the view plane (voxel.js toView). The middle of the screen is kept
    // over the map. While placing, it may go past the top edge by the placement bar's height, so a base by the top of
    // the map (Three Crossings' north-west start) is not stuck under the bar, which takes the taps.
    const vw = W / cam.z, vh = H / cam.z, top = placeMargin() / cam.z;
    let [x, y] = fromView(cam.x + vw / 2, cam.y + vh / 2);
    // Keep the middle of the screen a little inside the map (more when zoomed out), so less of the haze past the
    // edge shows; at most EDGE_KEEP cells, so a base by the edge can still be centred.
    // (Wide view: the cap grows as the view widens past the old widest, so no more of the haze past the edge shows than there.)
    const m = (EDGE_TRY === 'clamp' || EDGE_TRY === 'both') && wideOn() && cam.z < zMinOld() - 1e-6 ? Math.min(0.42 * Math.min(vw, vh / VIEW.F), WORLD / 2)
      : Math.min(EDGE_KEEP * CELL * (wideOn() ? Math.max(1, zMinOld() / cam.z) : 1), 0.22 * Math.min(vw, vh / VIEW.F), WORLD / 2);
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
  // ?edge=dark|clamp|both (PC HUD round 3, a comparison only; the default is unchanged): dark, the haze in a deep dark slate;
  // clamp, the camera's middle kept farther inside the map in the wide view (every edge still in reach: at most 42% of the view).
  const hazeRGB = () => (EDGE_TRY === 'dark' || EDGE_TRY === 'both' ? (snowy() ? [58, 64, 72] : [14, 17, 20]) : snowy() ? [196, 204, 214] : [104, 116, 124]);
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
    if (HUD4 && G.teams && G.teams[G.me]) { Portraits.keepOnly(G.teams[G.me].faction); Portraits.warmUp(G.teams[G.me].faction); }   // (Phase 2.8: other factions' portraits let go, this battle's ready before its first card)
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
    ui.sidebar.dataset.faction = (G.teams[G.me] && G.teams[G.me].faction) || faction;   // (the side shown: also right for a start not made from the menu)
    cameoSig = { L: '', R: '', T: '', P: '' }; selSig = ''; lastCredits = null;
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
    cam.z = wideOn() ? wideStart() : Math.max(1, Math.min(2.5, Math.round((W / (CELL * 18)) * 4) / 4));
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
    newWorld(o.faction, o.diff || 'normal', o.seed, o.me, true, o.map, o.sides, false, o.land);   // (land: a saved battle's own, from the game server)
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
    newWorld(sides[0] ? sides[0].faction : 'allies', 'normal', h.seed, 0, true, h.map, sides.length >= 2 ? sides : null, false, h.land !== undefined ? h.land : h.seed);   // (a replay from before maps had a `layoutSeed`: one seed for both)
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
  // (a private offline preview, build-single-file.py --offline: no online play; the page cannot reach any other address anyway)
  $('onlineBtn').addEventListener('click', () => { if (window.RH_BUILD && RH_BUILD.offline) { alert('Online play is off in this private preview: it is single player only.'); return; } Online.open(faction); });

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
  const sideName = (f) => factionName(f);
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
  // "Crew 3/3: Veteran, Rookie, Rookie" (the selection's name line)
  const crewLine = (b) => { const c = crewOf(b).sort((p, q) => p.id - q.id); return `Crew ${c.length}/${b.def.crew.n}` + (c.length ? ': ' + c.map((u) => VET.names[u.rank || 0] || 'Rookie').join(', ') : ''); };
  // A crewed post selected (world.js crewed posts, the Rebels' Rocket Emplacement): under it, one plate per crew place, lit while
  // that soldier is there, with his rank (gold chevrons, a star for elite) and a small health line; an empty place is dark.
  function drawCrew(g, b, bx) {
    const crew = crewOf(b).sort((p, q) => p.id - q.id), n = Math.max(b.def.crew.n, crew.length), W = 9, gap = 2;
    const x0 = Math.round((bx[0] + bx[2]) / 2 - (n * W + (n - 1) * gap) / 2), y0 = Math.round(bx[3] + 3);
    for (let i = 0; i < n; i++) {
      const u = crew[i], x = x0 + i * (W + gap);
      g.fillStyle = '#000'; g.fillRect(x - 1, y0 - 1, W + 2, 12);
      g.fillStyle = u ? '#4a5a34' : '#2a2a2a'; g.fillRect(x, y0, W, 10);
      if (!u) continue;
      g.fillStyle = '#d8cfa8'; g.fillRect(x + 3, y0 + 1, 3, 2); g.fillRect(x + 2, y0 + 3, 5, 3);   // (a little soldier)
      const r = u.rank || 0;
      g.fillStyle = '#ffd65a';
      if (r >= VET.at.length) { g.fillRect(x + 2, y0 + 7, 5, 1); g.fillRect(x + 4, y0 + 6, 1, 3); }
      else for (let k = 0; k < r; k++) g.fillRect(x + 1 + k * 2, y0 + 7, 1, 2);
      const f = u.hp / u.maxHp;
      g.fillStyle = f > 0.5 ? '#3ed04a' : f > 0.25 ? '#e8d23a' : '#e03a2a'; g.fillRect(x, y0 + 10, Math.max(1, Math.round(W * f)), 1);
    }
  }
  // Repair or Sell mode (computers, PC test build): the structure under the pointer outlined, yellow (repair), red (sell)
  // or grey (not one this mode can take), with what a click there does; the structure picked to sell stays outlined.
  let fixLabel = null;
  function fixPreview(g) {
    const under = hover.in && !gesture ? fixTarget(s2w(hover.x, hover.y)) : null;
    let tag = null;
    const show = (b, col, text) => {
      const [x0, y0, x1, y1] = bldBox(b);
      g.save();
      g.strokeStyle = '#000'; g.lineWidth = 2; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([3, 2]); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.restore();
      if (text) tag = { text, col, x: ((x0 + x1) / 2 - cam.x) * cam.z, y: (y0 - cam.y) * cam.z };
    };
    const armed = fixMode === 'sell' && sellArmed && sellReady(sellArmed) ? sellArmed : null;
    if (armed && armed !== under) show(armed, '#ff4a3a', `SELL $${sellValue(armed)}?`);
    if (under) {
      if (fixMode === 'repair') show(under, canFix(under) ? '#ffd23e' : '#9a9a90', canFix(under) ? (under.repairing ? 'STOP REPAIR' : 'REPAIR') : under.team === G.me ? 'NOT DAMAGED' : '');
      else show(under, canSell(under) ? '#ff4a3a' : '#9a9a90', !canSell(under) ? (under.team === G.me && under.type === 'cy' ? 'CANNOT SELL' : '')
        : under === armed ? `CLICK AGAIN: SELL FOR $${sellValue(under)}` : `SELL FOR $${sellValue(under)}`);
    }
    fixTag(tag);
  }
  // The label over the outlined structure: on the screen, so it stays sharp at every zoom.
  function fixTag(tag) {
    if (!fixLabel) { if (!tag) return; fixLabel = document.createElement('div'); fixLabel.id = 'fixLabel'; document.body.append(fixLabel); }
    fixLabel.hidden = !tag;
    if (!tag) return;
    const r = canvas.getBoundingClientRect();
    if (fixLabel.textContent !== tag.text) fixLabel.textContent = tag.text;
    fixLabel.style.color = tag.col; fixLabel.style.borderColor = tag.col;
    fixLabel.style.left = Math.round(r.left + tag.x) + 'px'; fixLabel.style.top = Math.round(r.top + tag.y - 4) + 'px';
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
    for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) if (fogCur[y * MAP + x]) return false;   // (dynamic fog: any fog drawn there)
    return true;
  };
  // (round 7, 2026-12-17, GLR.opt.shr: the fog over the raised ground (hud) recorded for WebGL in blocks of SHR_B world px, each
  // kept (gl.js R.keep) while the explored map (shroudCanvas._ver) and the craters in it (look.js lookDigAt: they change the
  // ground's planes) stay the same. Each block draws its whole chunks, those past the view too (off the screen); a chunk
  // that is all explored round about draws nothing, so drawing one more changes no pixel; the fog is one colour, so the order
  // the chunks overlap in does not matter. Zoomed out it was ~1,100 chunks a frame, each set up and recorded again.)
  const SHR_B = 384;
  let shrBlocks = null;
  const shroudKept = (v, warp, fx0, fy0, fx1, fy1) => {
    if (!shrBlocks || shrBlocks.g !== G || shrBlocks.f !== hillFits) shrBlocks = { g: G, f: hillFits, m: new Map() };
    const ver = shroudCanvas._ver || 0, N = HILL_CH, dig = typeof lookDigAt !== 'undefined' ? lookDigAt : null;
    shroudCanvas._keepOk = true;   // (gl.js keepable: a picture of its own, but kept here only while its _ver is the key)
    for (let by = Math.floor(fy0 / SHR_B) * SHR_B; by < fy1; by += SHR_B) for (let bx = Math.floor(fx0 / SHR_B) * SHR_B; bx < fx1; bx += SHR_B) {
      const id = (by / SHR_B) * 64 + bx / SHR_B;
      let B = shrBlocks.m.get(id);
      if (!B) shrBlocks.m.set(id, B = { id });
      // (round 8: the block's own explored cells, with a cell's margin round it (shroudClear and the fog's soft edge reach one
      // cell out), as its key, not the whole map's _ver: a cell explored anywhere made every block record its fog again, which
      // in a big battle was most frames. The kept quads still show the fog picture as it is now (gl.js spriteTex follows _ver).)
      const c0 = Math.max(0, Math.floor(bx / CELL) - 1), c1 = Math.min(MAP, Math.ceil((bx + SHR_B) / CELL) + 1), r0 = Math.max(0, Math.floor(by / CELL) - 1), r1 = Math.min(MAP, Math.ceil((by + SHR_B) / CELL) + 1);
      let sn = 0, sw = 0;
      for (let r = r0; r < r1; r++) for (let c = c0, i = r * MAP + c0; c < c1; c++, i++) if (fogCur[i] !== 255) { sn++; sw = (sw + i * 2654435761 + fogCur[i] * 40503) >>> 0; }   // (dynamic fog: the drawn darkness is the key)
      GLR.keep(v, B, (GLR.opt.shrm ? sn + ':' + sw : ver) + ',' + ((dig && dig.get(id)) || 0) + (GLR.opt.shrm ? 'm' : ''), () => {
        if (GLR.opt.shrm) {
          // (round 8, GLR.opt.shrm: along each row, chunks on the same plane (the same hillFit numbers, so set() gives the same
          // transform and no overlap lies between them) drawn as one quad of the fog picture: the same mapping, so the same
          // pixels; a run all explored round about is left out. Flat ground is most of a map: ~1,550 quads a frame to ~300.)
          for (let cy = by; cy < Math.min(WORLD, by + SHR_B); cy += N) {
            let run = null;
            const put = () => { if (run && run.dark) { warp.set({ X0: run.x0, Y0: cy }); v.drawImage(shroudCanvas, run.x0 / CELL, cy / CELL, (run.x1 - run.x0) / CELL, (run.y1 - cy) / CELL, run.x0 - run.l, cy - run.t, run.x1 - run.x0 + run.l + run.r, run.y1 - cy + run.t + run.b); } };
            for (let cx = bx; cx < Math.min(WORLD, bx + SHR_B); cx += N) {
              const X1 = Math.min(WORLD, cx + N), Y1 = Math.min(WORLD, cy + N);
              if (shroudClear(cx, cy, X1, Y1)) { put(); run = null; continue; }   // (explored all round: ends a run, as it draws nothing)
              const f = warp.fitOf({ X0: cx, Y0: cy }), L = hillLaps(cx, cy, X1, Y1);
              if (run && f.Lx === run.f.Lx && f.Ly === run.f.Ly && f.F0 === run.f.F0 && L[1] === run.t && L[3] === run.b && !run.r && !L[0] && Y1 === run.y1) { run.x1 = X1; run.r = L[2]; continue; }
              put();
              run = { x0: cx, x1: X1, y1: Y1, f, l: L[0], t: L[1], r: L[2], b: L[3], dark: true };
            }
            put();
          }
          return;
        }
        for (let cy = by; cy < Math.min(WORLD, by + SHR_B); cy += N) for (let cx = bx; cx < Math.min(WORLD, bx + SHR_B); cx += N) {
          const X1 = Math.min(WORLD, cx + N), Y1 = Math.min(WORLD, cy + N);
          if (shroudClear(cx, cy, X1, Y1)) continue;
          warp.set({ X0: cx, Y0: cy });
          const [l, t, r, b] = hillLaps(cx, cy, X1, Y1);
          v.drawImage(shroudCanvas, cx / CELL, cy / CELL, (X1 - cx) / CELL, (Y1 - cy) / CELL, cx - l, cy - t, X1 - cx + l + r, Y1 - cy + t + b);
        }
      });
    }
    warp.flat();
  };
  const houseSeen = (h) => G.seen[idx(h.cx, h.cy)] || G.seen[idx(h.cx + h.w - 1, h.cy + h.h - 1)];
  // DYNAMIC FOG (world.js DYNAMIC FOG OF WAR). fogLive(): what this device shows live (the player's live sight; everything in map
  // view or watching). On an online guest's copy the host sends only what is in their live sight and leaves enemy structures as
  // last seen, so there everything present is shown (the old rule). Otherwise an enemy unit shows in live sight only, and an
  // enemy structure out of sight is drawn as remembered (fogGhosts: the copy taken when last seen, also one since destroyed).
  const FX_ANYWHERE = { ordAtk: 1, ordMove: 1, ring: 1, warn: 1, sweep: 1 };   // (the player's own markers and cues: drawn in the fog too)
  // Two questions kept apart (R2): what may be shown (on a guest's copy the host has already decided: everything there is shown),
  // and how dark the fog is drawn (on a guest too: their own live sight, worked out on their copy from their side's and allies'
  // units and structures and the reconnaissance the host sends, s.sw; the same function the host uses, world.js liveSight).
  const fogOff = () => G.me < 0 || !G.fog || G.seen !== G.fog[G.me];   // (map view, watching, spectators, replays: no fog levels)
  const fogPlain = () => !!G.remote || fogOff();   // (what is shown is not filtered here: a guest's copy, or no fog levels)
  const fogLive = () => (fogOff() ? G.seen : liveSight(G.me));   // (live sight for the drawn fog, host and guest alike)
  const liveAtPos = (L, x, y) => !!L[cellOfPos(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)))];
  const visibleToPlayer = (e) => !e.inHouse && (alliedSides(e.team, G.me) || (!camoHidden(e, G.me) && (fogPlain()
    ? (e.kind === 'bld' ? (G.seen[idx(e.cx, e.cy)] || G.seen[idx(e.cx + e.w - 1, e.cy + e.h - 1)]) : seenAt(e.x, e.y))
    : (e.kind === 'bld' ? bldLive(fogLive(), e) : liveAtPos(fogLive(), e.x, e.y)))));
  // Remembered enemy structures not in live sight now: their last-seen copies (world.js fogRemember), to draw instead.
  const fogGhosts = () => {
    if (fogPlain() || !G.mem) return [];
    const m = G.mem[allyOf(G.me)], L = fogLive(), out = [];
    if (m) for (const id in m) { const r = m[id], e = G.byId.get(+id); if (!r.alive || bldLive(L, r)) continue; out.push(r); }   // (R2: in sight the thing itself is drawn, or nothing)
    return out;
  };
  // Ore as this device shows it: live in sight, else as the side last saw it (G.oreMem).
  const fogOre = () => {
    if (fogPlain() || !G.oreMem) return null;
    const om = G.oreMem[allyOf(G.me)];
    return om ? { om, L: fogLive() } : null;
  };
  const oreShown = (F, c) => (F && !F.L[c] ? F.om.ore[c] : G.ore[c]);
  const gemShown = (F, c) => (F && !F.L[c] ? F.om.gem[c] : G.gem[c]);
  // Walls and gates as this device shows them (R2): live in sight (and the player's own and allies' anywhere), else as last seen
  // (world.js G.wallMem). fogWalls() once per frame: null where there are no fog levels or on a guest's copy (the host sent them so).
  const fogWalls = () => {
    if (fogPlain() || !G.wallMem) return null;
    const W = G.wallMem[allyOf(G.me)];
    return W ? { W, L: fogLive() } : null;
  };
  const wNow = (F, c) => !F || F.L[c] || (G.wall[c] && alliedSides(G.wallTeam[c], G.me));
  const wallId = (F, c) => (wNow(F, c) ? G.wall[c] : F.W.w[c]);
  const wallTm = (F, c) => (wNow(F, c) ? G.wallTeam[c] : F.W.t[c]);
  const wallHpAt = (F, c) => (wNow(F, c) ? G.wallHp[c] : F.W.h ? F.W.h[c] : G.wallHp[c]);
  // A village house as this device shows it (R2): itself in live sight, else as remembered (fogGhosts draws those), else nothing.
  const houseShown = (h) => {
    if (fogPlain() || !G.mem) return h.alive && houseSeen(h) ? h : null;
    if (bldLive(fogLive(), h)) return h.alive ? h : null;
    const r = (G.mem[allyOf(G.me)] || {})[h.id];
    return r && r.alive ? r : null;
  };
  // A picture as last seen (R2), for the LAST SEEN label: a remembered copy here, or on an online guest's copy an enemy structure
  // out of their live sight (the host sends those as last seen, so the copy's own data is the memory).
  const lastSeen = (e) => !!e && (!!e.ghost || (!!G.remote && (e.kind === 'bld' || e.kind === 'house') && G.me >= 0 && hostile(e.team, G.me) && !bldLive(fogLive(), e)));
  // What the player has selected, kept to what they may know (R2): an enemy structure out of sight is its remembered picture
  // (LAST SEEN), the picture gives way to the structure once it is seen, and goes once it is found gone.
  const fogSelection = () => {
    if (fogPlain() || !G.mem || !G.selection.length) return;
    let ch = false;
    const out = [];
    for (const e of G.selection) {
      let n = e;
      if (e.ghost || ((e.kind === 'bld' || e.kind === 'house') && !alliedSides(e.team, G.me))) n = e.kind === 'house' ? houseShown(G.byId.get(e.id) || e) : fogNow(G.me, e);
      if (n !== e) ch = true;
      if (n) out.push(n);
    }
    if (ch) G.selection = out;
  };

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
    if (s && s.img && !(typeof ImageBitmap !== 'undefined' && s.img instanceof ImageBitmap)) spriteUsed.set((FLAT_PASS ? mkey + '~flat' : mkey) + '|' + fkey, spriteNow);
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
// (round 4: a structure's footing and ramp, look.js drawFoundation, kept as quads while what they are drawn from stays the same:
// gl.js R.keep. The key: the structure's height, built or not (the ramp shows once built), snow, its place; the owner an object
// of its own per structure (KEPT is a WeakMap: let go with the structure; a new map is a new G with new structures).)
const FOUND_OWN = new WeakMap();
const foundOwner = (e) => { let o = FOUND_OWN.get(e); if (!o) FOUND_OWN.set(e, (o = {})); return o; };
// The ground's height where the footing and the ramp meet it is in the key too: a crater dug beside a structure (world.js
// digCrater, G.dig) changes them, and they are drawn again.
const foundKey = (e) => {
  if (!LOOK.hills || typeof bldLift !== 'function') return 'flat';
  const M = FOUND_M, x0 = e.cx * CELL - M, y0 = e.cy * CELL - M, x1 = (e.cx + e.w) * CELL + M, y1 = (e.cy + e.h) * CELL + M;
  let h = gLift(x0, y0) + 3 * gLift(x1, y0) + 7 * gLift(x1, y1) + 13 * gLift(x0, y1);
  const r = typeof rampOf === 'function' && rampOf(e);
  if (r) for (let i = 0; i <= 6; i++) { const y = r.y0 + (r.y1 - r.y0) * i / 6; h += (17 + i) * gLift(r.xa, y) + (29 + i) * gLift(r.xb, y); }
  return `${bldLift(e)}|${e.buildT >= 1 ? 1 : 0}|${typeof snowy === 'function' && snowy() ? 1 : 0}|${e.cx},${e.cy}|${h.toFixed(2)}`;
};
const CASH_PICS = new Map();   // (bounty labels as pictures: hud's cashPic in draw)
function draw() {
    if (G && G.selection) fogSelection();   // (R2: the selection kept to what the player may know)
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
    // (R3: as the player knows it, world.js spanView and terrView: a span lost out of sight is drawn standing until they look there)
    const sig = (G.spans || []).map((s) => (spanView(s).alive ? 1 : 0)).join('');
    if (sig !== spanSig) {
      spanSig = sig;
      for (const s of G.spans || []) for (const c of s.cells) { mtctx.fillStyle = terrainMini()[terrView(c)]; mtctx.fillRect(cellX(c), cellY(c), 1, 1); }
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
    if (typeof tpackV10NewFrame === 'function' && typeof V10_V11 !== 'undefined' && V10_V11) tpackV10NewFrame();   // (V11: the resource tiles' frame)
    GLR.screenK = z * DPR; GLR.zoomNow = z; GLR.dprNow = DPR;   // (gl.js V11: the screen's pixels a view pixel, for a frame of the screen's own size)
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
      const list = [], OF = fogOre();
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        const c = idx(cx, cy), o = oreShown(OF, c);
        if (o && onScr((cx + 0.5) * CELL, (cy + 0.5) * CELL, 40, 40, 40)) list.push({ cx, cy, o, gem: gemShown(OF, c), key: viewDepth((cx + 0.5) * CELL, (cy + 0.5) * CELL) });
      }
      list.sort((a, b) => a.key - b.key);
      for (const r of list) { if (glRec) GLR.listDepth(r.key + 12); onHill(v, (r.cx + 0.5) * CELL, (r.cy + 0.5) * CELL, () => drawOre(v, r.cx, r.cy, r.o, r.gem)); }
      if (glRec) GLR.listDepth(null);
    } else if (warp) {
      // (Only the chunks that show: the world box round a turned screen is about three times the screen.)
      const chunks = G.ground.chunks(sx, sy, sw, sh).filter((c) => { const b = c.box = warp.box(c); return b[2] > vx - 2 && b[0] < vx + VW + 2 && b[3] > vy - 2 && b[1] < vy + VH + 2; }).sort((a, b) => a.key - b.key);
      ores = []; const OF = fogOre();
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        const c = idx(cx, cy), o = oreShown(OF, c);
        if (o && onScr((cx + 0.5) * CELL, (cy + 0.5) * CELL, 40, 40, 40)) ores.push({ cx, cy, o, gem: gemShown(OF, c), key: viewDepth((cx + 0.5) * CELL, (cy + 0.5) * CELL) + 40 });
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
      const OF = fogOre();
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {   // ore (dynamic fog: as last seen out of sight)
        const c = idx(cx, cy), o = oreShown(OF, c);
        if (o && onScr((cx + 0.5) * CELL, (cy + 0.5) * CELL, 40, 40, 40)) drawOre(v, cx, cy, o, gemShown(OF, c));
      }
      G.ground.draw(v, 'd', sx, sy, sw, sh, sx, sy);
    }
    // (not under WebGL: its ground goes on past the edge, gl.js drawGhosts, so there is no hard line to soften; the 2D way keeps it)
    if (past && !glRec) edgeSeam(v, ox, oy, bw, bh);
    // Walls and gates on explored ground (art.js wallPic). A gate stands open while one of its own alliance is beside it.
    const wallsHere = [];   // (sorted in with the units below, art.js drawWallIso)
    const FW = fogWalls(), WI = (k) => wallId(FW, k);   // (R2: walls out of sight as last seen)
    if (G.wallN || FW) {
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        const c = idx(cx, cy), id = WI(c);
        if (!id || !G.seen[c]) continue;
        const wt = wallTm(FW, c), d = WALL_BY_ID[id], tm = G.teams[wt];
        let mask = (cy > 0 && WI(c - MAP) ? 1 : 0) | (cx < MAP - 1 && WI(c + 1) ? 2 : 0) | (cy < MAP - 1 && WI(c + MAP) ? 4 : 0) | (cx > 0 && WI(c - 1) ? 8 : 0);
        // Diagonal joins (16 NE, 32 SE, 64 SW, 128 NW): a piece touching another only at a corner, a diagonal wall.
        if (!d.gate) for (const [dx, dy, bit] of WALL_DIAG) {
          const x = cx + dx, y = cy + dy;
          // (A gate's middle only when it lies diagonally this way: the wall runs on into it. A gate's end any way: it draws a
          // stub of wall out to that corner, art.js drawWallIso.)
          const k = idx(x, y), wd = inMap(x, y) && WALL_BY_ID[WI(k)];
          if (wd && !WI(idx(x, cy)) && !WI(idx(cx, y)) && (!wd.gate || WI(k) === 6 || gateDiag(k) === dx * dy)) mask |= bit;
        }
        let open = 0, gm = 0;
        if (d.gate) {                                                       // its barrier sinks and rises over about a third of a second (looks only)
          // The three cells of a gate are drawn as one and open as one, when one of its alliance is beside any of it.
          const cs = gateCells(c), xs = cs.map(cellX), ys = cs.map(cellY), now = performance.now();
          const bx0 = Math.min(...xs) * CELL - 22, by0 = Math.min(...ys) * CELL - 22, bx1 = (Math.max(...xs) + 1) * CELL + 22, by1 = (Math.max(...ys) + 1) * CELL + 22;
          const want = wNow(FW, c) && G.entities.some((e) => e.alive && e.kind === 'unit' && !isAirborne(e) && e.x > bx0 && e.x < bx1 && e.y > by0 && e.y < by1 && alliedSides(e.team, wt)) ? 1 : 0;
          let s = gateAnim.get(c);
          if (!s || now - s.t > 1000) gateAnim.set(c, s = { v: want, t: now });
          const step = (now - s.t) / 350; s.t = now;
          s.v = want > s.v ? Math.min(1, s.v + step) : Math.max(0, s.v - step);
          open = Math.round(s.v * GATE_STEPS);
        }
        wallsHere.push({ kind: 'wall', c, cx, cy, x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, id, mask, gm, open, col: tm ? tm.pal.main : '#888', hurt: wallHpAt(FW, c) < d.hp / 2 });
      }
    }
    // Painted bridges over the painted ones (models.js bridgeSprite; not a span that is down).
    // (V11 Phase 4A, Copper Bluffs: the modular bridge, tpack.js tpackV11Bridge: `under` here, its near parapet's strips into the list)
    const v11Rails = [], v11B = typeof tpackV11BridgeFor === 'function' && tpackV11BridgeFor(G.mapId);
    // (contributor's change by JGFortanelli: with the V11 bridge, a ship under a deck is drawn before the bridge, so the deck
    // covers it; the list's order decides in WebGL too)
    // (contributor's change by JGFortanelli: Rivergate City's quay walls, tpack.js tpackQuays, over the water's edge, under ships and bridges)
    const quays = typeof tpackQuays === 'function' ? tpackQuays() : null;
    if (quays) { if (glRec) GLR.listDepth(null); for (const q of quays) if (q.at.x < ox + bw + 400 && q.at.y < oy + bh + 400 && q.at.x + 16 * CELL > ox - 400 && q.at.y + 16 * CELL > oy - 400) { const up = v.upright; v.upright = true; blit(v, q, q.at.x, q.at.y, false); v.upright = up; } }
    const shipsUnder = new Set();
    if (v11B) for (const e of G.entities) if (e.alive && e.kind === 'unit' && e.def.naval && e.x > ox - 80 && e.x < ox + bw + 80 && e.y > oy - 80 && e.y < oy + bh + 80 && visibleToPlayer(e) && decksOver(e)) {
      shipsUnder.add(e); if (glRec) GLR.listDepth(viewDepth(e.x, e.y) + 10 + e.def.size.len); onHill(v, e.x, e.y, () => drawUnit(v, e, G.t));
    }
    if (glRec) GLR.listDepth(null);
    if (typeof bridgeSprite === 'function' || v11B) (G.bridges || []).forEach((b, bi) => {   // (this build: no generic bridge picture; Copper Bluffs' V11 bridge)
      const down = (G.spans || []).some((s) => s.bi === bi && !spanView(s).alive);
      if (down && !v11B) return;
      const b11 = v11B ? tpackV11Bridge(b) : null;
      if (down) {   // (contributor's change by JGFortanelli: the V11 bridge destroyed, its broken ends and wreckage, tpack.js)
        const r = b11 && b11.ruin ? b11.ruin() : null; if (!r) return;
        if (glRec) GLR.listDepth(Math.max(viewDepth(b.a.x, b.a.y), viewDepth(b.b.x, b.b.y)) + b.w);
        { const up = v.upright; v.upright = true; blit(v, r, b11.at.x, b11.at.y, false); v.upright = up; }
        if (glRec) GLR.listDepth(null);
        return;
      }
      // (V12 Phase 1: with the V11 bridge, never the generic picture while its sheet loads (that fetched 6 MB for nothing);
      // only if the sheet failed to load)
      const sp = b11 ? b11.under : v11B && !(typeof V11B_FAIL !== 'undefined' && V11B_FAIL) ? null : typeof bridgeSprite === 'function' ? bridgeSprite(b) : null; if (!sp) return;
      if (b11) { sp.at = b11.at; for (const r of b11.strips) v11Rails.push(r); }
      if (sp.at.x > ox + bw + 400 || sp.at.y > oy + bh + 400 || Math.max(b.a.x, b.b.x) < ox - 400 || Math.max(b.a.y, b.b.y) < oy - 400) return;
      if (glRec) GLR.listDepth(Math.max(viewDepth(b.a.x, b.a.y), viewDepth(b.b.x, b.b.y)) + b.w);   // (its nearest end: never hidden by the bank)
      { const up = v.upright; v.upright = true; blit(v, sp, sp.at.x, sp.at.y, false); v.upright = up; }   // (a picture that stands upright, as the list's are)
      if (glRec) GLR.listDepth(null);
    });
    // Destroyed bridge spans: water and broken ends over the painted bridge (art.js spanRuin).
    for (const s of G.spans || []) if (!spanView(s).alive && !(v11B && G.bridges[s.bi] && tpackV11Bridge(G.bridges[s.bi])) && s.x > ox - 400 && s.x < ox + bw + 400 && s.y > oy - 400 && s.y < oy + bh + 400) { const p = spanRuin(s); v.drawImage(p.c, p.x, p.y); }
    const x0 = ox - 80, y0 = oy - 80, x1 = ox + bw + 80, y1 = oy + bh + 80;
    const inView = (e) => e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1 && onScr(e.x, e.y);
    lap('gnd'); if (typeof lowVegDraw === 'function') lowVegDraw(v, ox - 20, oy - 4, ox + bw + 20, oy + bh + 40, (x, y) => onScr(x, y, 30, 20, 40), vx, vy, VW, VH);   // V7 undergrowth (art.js): over the ground, under bodies, wrecks, trees and units
    lap('low');   // (V7: its own part of the frame's time, art.js drawParts)
    for (const fx of G.effects) if ((fx.type === 'husk' || fx.type === 'corpse') && fx.t >= 0 && onScr(fx.x, fx.y)) { if (glRec) GLR.listDepth(viewDepth(fx.x, fx.y) + 10 + craterSink(fx.x, fx.y)); onHill(v, fx.x, fx.y, () => drawEffect(v, fx)); }
    // What fights leave lying for a while (aftermath.js): blood, scraps, weapons, metal and scorch flat on the ground, then
    // wrecks and bodies, on explored ground only, at the ground's height, sorted into the WebGL list like the old husks.
    amDraw(v, x0 - 40, y0 - 40, x1 + 40, y1 + 40, (x, y) => onScr(x, y, 40, 40, 40), (x, y, dz, fn) => { if (glRec) GLR.listDepth(viewDepth(x, y) + dz + craterSink(x, y)); onHill(v, x, y, fn); }, glRec ? (x, y, dz) => GLR.listDepth(viewDepth(x, y) + dz + craterSink(x, y)) : null);
    if (glRec) GLR.listDepth(null);
    const treeShows = (x, y) => onScr(x, y, 60, 30, 90);
    if (glRec && typeof groundProps === 'function') groundProps(v, x0, y0, x1, y1, (x, y) => onScr(x, y, 12, 12, 12), cam.z);   // grass, shrubs and stones in 3D (vox3d.js)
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
    for (const g of fogGhosts()) if (inView(g)) ground.push(g);   // (dynamic fog: remembered enemy structures, as last seen)
    for (const e of G.entities) {
      if (!inView(e) || !visibleToPlayer(e) || shipsUnder.has(e)) continue;
      // Parked aircraft too, so they show on top of their Helipad or Airfield.
      if (e.kind === 'unit' && e.cls === 'air') air.push(e);
      else if (e.kind === 'unit' && e.def.naval && decksOver(e)) underDeck.push(e);   // (a ship under a bridge: below)
      else ground.push(e);
    }
    // Village houses on explored ground (world.js genVillage), sorted in with everything else.
    for (const t of trees) ground.push(t);
    for (const r of (G.ground && G.ground.rocks) || []) if (inView(r) && G.seen[cellOfPos(r.x, r.y)]) ground.push(r);   // painted rock piles (models.js ROCK_PICS)
    for (const w of wallsHere) ground.push(w);
    for (const h of G.houses || []) if (h.x > x0 - 60 && h.x < x1 + 60 && h.y > y0 - 60 && h.y < y1 + 120 && houseShown(h) === h) ground.push(h);   // (R2: remembered ones come with fogGhosts)
    for (const p of G.props || []) if (inView(p) && G.seen[cellOfPos(p.x, p.y)]) ground.push(p);
    for (const r of v11Rails) ground.push(r);   // (V11 Phase 4A: the bridge's near parapet, in strips)
    const HL = fogPlain() ? G.seen : fogLive();   // (R2: abandoned vehicles and structures coming down: in live sight)
    for (const h of G.hulks || []) if (h.alive && inView(h) && HL[cellOfPos(h.x, h.y)]) ground.push(h);
    // Structures coming down (world.js fallDown), sorted in as the structure was.
    for (const fx of G.effects) if (fx.type === 'fall' && fx.t >= 0 && inView(fx) && HL[cellOfPos(fx.x, fx.y)]) ground.push({ kind: 'fall', fx, cx: fx.cx, cy: fx.cy, w: fx.w, h: fx.h, x: fx.x, y: fx.y });
    lap('list');
    lookView = v; cliffItems(ground, x0, y0, x1, y1, onScr);   // tall rock (look.js prototype, off by default)
    // Ships under a bridge (art.js decksOver): drawn now, after the ground and its moving water (cliffItems: look.js drawWater); then the raised bridges (art.js drawBridges) over them.
    // Units on a deck are drawn later with everything else, lifted to its height (look.js standLift), on top.
    for (const e of underDeck) { if (glRec) GLR.listDepth(viewDepth(e.x, e.y) + 10 + e.def.size.len); onHill(v, e.x, e.y, () => drawUnit(v, e, G.t)); }
    if (glRec) GLR.listDepth(null);
    const decks = drawBridges(v, ox - 60, oy - 60, ox + bw + 60, oy + bh + 60, ground);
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
    lap('list');
    depthSort(ground);
    if (decks) for (const deck of decks) insertBridgeDeck(ground, deck, posOf);
    lap('sort');   // (the depth sort alone: diag.js frame benchmark)
    v.upright = true;   // from here on, pictures, pixels and labels stand upright (art.js uprightCtx)
    lap('list');   // tree shadows, the lists and the sort
    // Each on the raised ground (look.js onHill): a structure or house at the middle of its footprint.
    const hillAt = (e) => (big(e) ? [(e.cx + e.w / 2) * CELL, (e.cy + e.h / 2) * CELL] : [posOf(e).x, posOf(e).y]);
    const drawOne = (e, v) => {   // (v: the view canvas, or gl.js's recorder while WebGL draws the list)
      if (e.kind === 'bld') { if (!e.def.camo) { if (glRec && GLR.opt.found) GLR.keep(v, foundOwner(e), foundKey(e), () => drawFoundation(v, e)); else drawFoundation(v, e); } drawStructure(v, e, G.t); lookAlive(v, e); lap('bld'); DP.nBld++; }   // (lookAlive: lookfx.js, living structures)
      else if (e.kind === 'house') { drawHouse(v, e); lap('bld'); DP.nBld++; }
      else if (e.kind === 'fall') { drawFall(v, e.fx); lap('bld'); }
      else if (e.kind === 'prop') { drawProp(v, e); lap('misc'); }
      else if (e.kind === 'rockpic') { blit(v, e.v9 && typeof tpackV9Sprite === 'function' && tpackV9Sprite(e.v, e.sc) || e.b6 && typeof tpackV9Cat === 'function' && tpackV9For(G.mapId) && tpackV9Cat('R') && tpackV9Sprite(tpackV9Kind('R')[e.v % 4], Math.min(0.8, e.sc * 1.6)) || e.b6 && typeof tpackV6Sprite === 'function' && tpackV6Sprite('boulders', e.v, e.sc, e.flip) || e.ab6 && typeof tpackV6Sprite === 'function' && tpackV6Sprite('abut', e.v, e.sc, e.flip) || (e.b5 && typeof tpackBoulder === 'function' ? tpackBoulder(e.v, e.sc, e.flip) : e.flip && typeof tpackRockFlip === 'function' ? tpackRockFlip(e.v, e.sc) : rockSprite(e.v, e.sc)), e.x, e.y, false); lap('misc'); }
      else if (e.kind === 'folk') { drawFolk(v, e.v); lap('misc'); }
      else if (e.kind === 'hen') { drawHen(v, e.v); lap('misc'); }
      else if (e.kind === 'wall') { drawWallIso(v, e); lap('bld'); }
      else if (e.kind === 'cliff') { drawCliff(v, e); lap('bld'); }
      else if (e.kind === 'hulk') { drawHulk(v, e); lap('unit'); }   // (rank.js: an abandoned vehicle)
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
    // (a tree's depth margin: room below its foot for its painted shadow, which the ground just in front cut off along a straight
    // line (the shadow seam); V11 Phase 3, Copper Bluffs: 32, else 14 as before)
    const treeDM = typeof tpackV11P3 === 'function' && tpackV11P3(G.mapId) ? 32 : 14;
    // Crags with WebGL: a run of them in the list is drawn in screen px from one transform change (look.js drawCliffAt).
    const fastCliff = glList && !occs, WM = fastCliff ? lv.getTransform() : null;
    let scr = false, scrUp = false;
    const toList = () => { if (scr) { lv.setTransform(WM); lv.upright = scrUp; scr = false; } };
    for (const e of ground) {
      if (e.kind === 'bdeck') {
        toList(); if (glList) GLR.listDepth(null);
        const up = lv.upright; lv.upright = false; e.draw(); lv.upright = up; continue;
      }
      if (occs) { while (oi < occs.length && occs[oi].key - 6 <= e._key) reHill(occs[oi++]); drawn.push(drawnBox(e)); }
      if (e.kind === 'brail') {   // (V11 Phase 4A: a strip of the bridge's near parapet, at the bridge's depth: the bank never cuts it)
        toList(); if (glList) GLR.listDepth(e._key + 60);
        const up = lv.upright; lv.upright = true; blit(lv, e.sp, e.at.x, e.at.y, false); lv.upright = up; continue;
      }
      if (glList) GLR.listDepth(e._key + (big(e) ? 2 : e.kind === 'tree' ? treeDM : e.kind === 'cliff' ? 16 : e.kind === 'unit' && e.def.naval ? 10 + e.def.size.len : 10 + craterSink(...hillAt(e))));   // (a ship reaches its length toward the camera from its middle: tested against the water that far in front, its near end was cut off)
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
    const SHL = fogPlain() ? null : fogLive();
    for (const p0 of G.projectiles) {
      if (p0.delay > 0) continue;
      if (SHL && !liveAtPos(SHL, p0.x, p0.y) && !(p0.team !== undefined && alliedSides(p0.team, G.me))) continue;   // (dynamic fog: shots in live sight, or our own)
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
        if (p.style === 'v2' || p.style === 'scud') {
          // The rocket, pointing along its flight as the camera sees it, with a flame at the tail. Drawn in screen pixels (standAt):
          // upright pixels have their positions turned and squashed like the ground, which laid the rocket on its side.
          const scud = p.style === 'scud', L = scud ? 8 : 6, k0 = Math.min(1, p.t / p.dur), m = v.getTransform();
          const hAt = (k) => p.z * (1 - k) + p.h * 4 * k * (1 - k);
          const scr = (k) => { const [wx, wy] = liftPt(p.sx + (p.tx - p.sx) * k, p.sy + (p.ty - p.sy) * k, hAt(k)); return [m.a * wx + m.c * wy, m.b * wx + m.d * wy]; };
          const A = scr(Math.max(0, k0 - 0.03)), B = scr(Math.min(1, k0 + 0.03)), dl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
          const bx = (B[0] - A[0]) / dl, by = (B[1] - A[1]) / dl, x = p.gx, y = p.gy;
          standAt(v, x, y, hAt(k0), () => {
            v.fillStyle = 'rgba(255,170,60,0.8)'; v.fillRect(Math.round(x - bx * (L + 2) - 1), Math.round(y - by * (L + 2) - 1), scud ? 4 : 3, scud ? 4 : 3);
            if (scud) { v.fillStyle = 'rgba(255,230,140,0.9)'; v.fillRect(Math.round(x - bx * (L + 1)), Math.round(y - by * (L + 1)), 2, 2); }
            const s = scud ? 3 : 2;
            for (let i = -L; i <= L; i++) { v.fillStyle = scud ? (i > L - 2 ? '#4b4f3a' : i > L - 5 ? ((i & 1) ? '#1c1c1a' : '#e2dccb') : '#c8b27a') : i > L - 2 ? '#b8302a' : '#c9c7bd'; v.fillRect(Math.round(x + bx * i), Math.round(y + by * i), s, s); }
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
    // (Round 16 test flag ?smoke=N, private: at most about N smoke puffs drawn on screen, every k-th kept; only what is drawn,
    // the battle's effects are unchanged. Off without the flag.)
    let smokeK = 1, smokeI = 0;
    if (PERF_SMOKE) { let n = 0; for (const fx of G.effects) if (fx.type === 'smoke' && fx.t >= 0 && fx.x > x0 && fx.x < x1 && fx.y > y0 && fx.y < y1) n++; smokeK = Math.max(1, Math.ceil(n / PERF_SMOKE)); }
    const FXL = fogPlain() ? null : fogLive();   // (dynamic fog: the battle's effects in live sight only; the player's own markers anywhere)
    for (const fx of DIAG.flags.nofx ? [] : G.effects) {   // (diag.js nofx: effects not drawn)
      if (FXL && !FX_ANYWHERE[fx.type] && !(fx.onlyTeam !== undefined && alliedSides(fx.onlyTeam, G.me)) && !(fx.warnTeam !== undefined && alliedSides(fx.warnTeam, G.me)) && !liveAtPos(FXL, fx.x, fx.y)) continue;
      if (!(fx.t >= 0 && fx.type !== 'husk' && fx.type !== 'corpse' && fx.type !== 'fall' && fx.type !== 'ordAtk' && fx.type !== 'warn' && fx.x > x0 && fx.x < x1 && fx.y > y0 && fx.y < y1 && fxShows(fx))) continue;
      if (smokeK > 1 && fx.type === 'smoke' && (smokeI++ % smokeK)) continue;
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
    // A bounty label ("+$n", black shadow under green) as a picture, centred, for the WebGL list (hud below; made once each, CASH_PICS).
    const cashPic = (n) => {
      let c = CASH_PICS.get(n); if (c) return c;
      const t = '+$' + n, font = 'bold 10px monospace', m = mkCanvas(1, 1).getContext('2d'); m.font = font;
      c = mkCanvas(Math.ceil(m.measureText(t).width) + 6, 20);
      const x = c.getContext('2d'); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#000'; x.fillText(t, c.width / 2 + 1, c.height / 2 + 1); x.fillStyle = '#7dff6a'; x.fillText(t, c.width / 2, c.height / 2);
      if (CASH_PICS.size > 120) CASH_PICS.clear();
      CASH_PICS.set(n, c); return c;
    };
    const hud = () => {
      // Bars, brackets and labels are drawn flat on the view plane (screen pixels), at their things' projected spots.
      v.upright = false;
      const onView = () => v.setTransform(1, 0, 0, 1, -vx, -vy);
      onView();
      // Bridge spans: health while under fire or while a ground target is being picked.
      for (const s of G.spans || []) {
        if (!G.seen[idx(Math.floor(s.x / CELL), Math.floor(s.y / CELL))]) continue;
        const sv = spanView(s);   // (R3: its health as last seen out of sight; hits out of sight are not shown)
        if (sv.alive && ((sv === s && G.t - s.hitT < 3) || aimSpan)) drawHealth(v, sv === s ? s : Object.assign({}, s, sv), ...toView(...liftPt(s.x, s.y, 2)), 40);
      }
      for (const h of G.houses || []) {
        if (!h.alive || !houseSeen(h) || !inView(h)) continue;
        const held = h.n && G.selection.some((u) => u.inHouse === h), bx = bldBox(h);
        if (held) brackets(v, ...bx);
        if (held || G.t - h.hitT < 3 || aimSpan) drawHealth(v, h, (bx[0] + bx[2]) / 2, bx[1] - 6, Math.min(40, h.w * 14));
      }
      if (fixMode) fixPreview(v); else if (fixLabel && !fixLabel.hidden) fixTag(null);
      // Attack confirmations (PC test build): over the units, with the selection brackets, so the target's sprite never hides them.
      for (const fx of G.effects) {
        // (and General Rank's cues, rank.js genWarn: wide rings on the ground the raised tiles would otherwise cover; their size reaches past the view's edge)
        if ((fx.type !== 'ordAtk' && fx.type !== 'warn') || !(fx.t >= 0) || fx.x < x0 - (fx.r || fx.len || 0) || fx.x > x1 + (fx.r || fx.len || 0) || fx.y < y0 - (fx.r || fx.len || 0) || fx.y > y1 + (fx.r || fx.len || 0)) continue;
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
      const labs = labsOf(G.teams[G.me]), techs = [], caps = [], prims = [], incs = [], sigs = [];
      for (const e of G.entities) {
        if (!inView(e) || !visibleToPlayer(e) || shipsUnder.has(e)) continue;
        if (e.kind === 'bld' && e.alive) {
          if (labs[e.id] && e.team === G.me && e.buildT >= 1) techs.push(e);
          if (e.capture > 0) caps.push(e);
          if (e.primary && e.team === G.me) prims.push(e);
          if (e.def.income && e.team === G.me && e.buildT >= 1) incs.push(e);   // (round 17: income.js incLabel)
        }
        if (e.type === 'sigop' && e.team === G.me && e.sig && e.sig.st !== 'off') sigs.push(e);
        const sel = selSet.has(e);
        const recent = G.t - e.hitT < 3;
        if (e.rank && e.kind === 'unit') drawRank(v, e);
        if (!sel && !recent) continue;
        if (e.kind === 'bld') {
          const bx = bldBox(e);
          if (sel) brackets(v, ...bx);
          if (sel && e.team === G.me && e.rally && e.exitCell !== undefined) { toWorld(); drawRally(v, e, e.rally); onView(); }
          drawHealth(v, e, (bx[0] + bx[2]) / 2, bx[1] - 6, Math.min(48, e.w * CELL - 8));
          if (sel && e.def.crew && alliedSides(e.team, G.me)) drawCrew(v, e, bx);
        } else {
          const inf = e.cls === 'inf', ik = inf ? visK : 1, r = inf ? Math.round(e.def.r * INF_SCALE * ik) + 2 : selR(e.def) + 2, [xx, yy] = unitSpot(e, inf ? 8 * INF_SCALE * ik : 3);   // (brackets round what is drawn)
          if (sel) brackets(v, xx - r, yy - r - (inf ? 3 : 0), xx + r, yy + r + (inf ? 2 : 0));
          drawHealth(v, e, xx, yy - r - (inf ? 7 : 5), Math.max(10, r * 2));
        }
      }

      // Research under way: a bar under each of this side's buildings doing it.
      for (const e of techs) {
        const rs = labs[e.id];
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
      // Secondary income (round 17, income.js): a gunmetal plate under each of this side's income structures, its next payout or
      // state; and over each Signals Operator setting up (amber) or on the air (green), a small mast mark. Owner only.
      for (const e of incs) {
        const L = incLabel(e);
        if (!L) continue;
        const [tx, ty] = toView(...hillPt(e.cx * CELL + e.w * CELL / 2, e.cy * CELL + e.h * CELL - 3));
        v.font = 'bold 7px monospace'; v.textAlign = 'center'; v.textBaseline = 'middle';
        const w = Math.max(v.measureText(L.main).width, L.sub ? v.measureText(L.sub).width : 0) + 8, h = L.sub ? 18 : 10, y0 = ty + 2;
        v.fillStyle = 'rgba(24,28,32,0.86)'; v.fillRect(tx - w / 2, y0, w, h);
        v.strokeStyle = '#59646c'; v.lineWidth = 1; v.strokeRect(tx - w / 2 + 0.5, y0 + 0.5, w - 1, h - 1);
        v.fillStyle = L.col; v.fillText(L.main, tx, y0 + 5.5);
        if (L.sub) { v.fillStyle = '#9be36b'; v.fillText(L.sub, tx, y0 + 13.5); }
      }
      for (const e of sigs) {
        const [ux, uy] = unitSpot(e, 8 * INF_SCALE * visK), on = e.sig.st === 'on', x = Math.round(ux + 5), y = Math.round(uy - 12);
        v.fillStyle = 'rgba(0,0,0,0.7)'; v.fillRect(x - 3, y - 4, 7, 9);
        v.fillStyle = on ? '#7dff6a' : '#ffb02e';
        v.fillRect(x, y - 2, 1, 6); v.fillRect(x - 2, y + 3, 5, 1);   // a mast on its base
        if (on ? Math.floor(G.t * 2) % 2 : true) { v.fillRect(x - 2, y - 3, 1, 2); v.fillRect(x + 2, y - 3, 1, 2); }   // its signal, blinking on the air
        else { v.fillRect(x - 1, y - 3, 3, 1); }
      }
      // Kill bounties (world.js bountyText): "+$n" in green, rising and fading over 1.6 s, upright on screen.
      for (const c of CASH_FX) {
        const a = G.t - c.t0;
        if (a < 0 || a > 1.6) continue;
        const [tx, ty] = toView(...hillPt(c.x, c.y));
        v.globalAlpha = a < 1 ? 1 : 1.6 - a > 0 ? (1.6 - a) / 0.6 : 0;
        // (WebGL: the label as a picture made once (cashPic), a quad like any other; as text it was cut out of the layer every
        // frame, and labels far apart made one box round them all: up to 190,000 px copied and uploaded a frame zoomed out)
        if (typeof v._shear === 'function' && GLR.opt.text) { const P = cashPic(c.n); v.drawImage(P, tx - P.width / 2, ty - 16 - a * 14 - P.height / 2); }
        else {
          v.font = 'bold 10px monospace'; v.textAlign = 'center'; v.textBaseline = 'middle';
          v.fillStyle = '#000'; v.fillText('+$' + c.n, tx + 1, ty - 16 - a * 14 + 1);
          v.fillStyle = '#7dff6a'; v.fillText('+$' + c.n, tx, ty - 16 - a * 14);
        }
        v.globalAlpha = 1;
      }

      // Shroud: black where the player has never looked, softened at the edges.
      // (Dynamic fog, 2026-12-21: three levels, black where never looked, FOG_DIM over uncovered ground out of live sight,
      // none in sight; each cell fades to its level over FOG_FADE s; straight there for a new battle or view (map view, watching).)
      {
        // (R2: each change of level takes FOG_FADE s whatever its size: 255 to 0, 102 to 0 or 255 to 102 alike. A cell whose level
        // changes again mid-fade turns from where it is drawn now and takes FOG_FADE s from there. What is shown or hidden does not
        // wait for the fade: that is live sight itself, read when drawing (visibleToPlayer).)
        const now = performance.now(), jump = fogFor.g !== G || fogFor.s !== G.seen || !fogAt || now - fogAt > 1000;
        fogFor.g = G; fogFor.s = G.seen;
        const dt = jump ? 0 : (now - fogAt) / 1000;
        fogAt = now; G.shroudDirty = false;
        const L = fogLive(), dim = Math.round(255 * FOG_DIM), d = shroudImg.data;
        let dark = 0, changed = jump;
        for (let i = 0; i < NCELLS; i++) {
          const aim = !G.seen[i] ? 255 : L[i] ? 0 : dim;
          if (jump) { fogAim[i] = aim; fogVal[i] = aim; fogRate[i] = 0; }
          else if (aim !== fogAim[i]) { fogAim[i] = aim; fogRate[i] = Math.max(1, Math.abs(aim - fogVal[i])) / FOG_FADE; }
          let v = fogVal[i];
          if (v !== aim) { v = v < aim ? Math.min(aim, v + fogRate[i] * dt) : Math.max(aim, v - fogRate[i] * dt); fogVal[i] = v; }
          const n = Math.round(v);
          if (n !== fogCur[i] || jump) { fogCur[i] = n; d[i * 4 + 3] = n; changed = true; }
          if (n) dark++;
        }
        shroudDark = dark;
        if (changed) {
          sctx.putImageData(shroudImg, 0, 0);
          shroudCanvas._ver = (shroudCanvas._ver || 0) + 1; shroudCanvas._own = true;   // (gl.js: changed, upload it again; a texture of its own)
        }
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
          if (typeof GLR === 'object' && GLR.opt && GLR.opt.shr && GLR.recOn(v)) shroudKept(v, warp, fx0, fy0, fx1, fy1);
          else warp.each(fx0, fy0, fx1, fy1, (X0, Y0, X1, Y1) => {
            const [l, t, r, b] = hillLaps(X0, Y0, X1, Y1);
            v.drawImage(shroudCanvas, X0 / CELL, Y0 / CELL, (X1 - X0) / CELL, (Y1 - Y0) / CELL, X0 - l, Y0 - t, X1 - X0 + l + r, Y1 - Y0 + t + b);
          }, shroudClear);
        } else v.drawImage(shroudCanvas, fx0 / CELL, fy0 / CELL, (fx1 - fx0) / CELL, (fy1 - fy0) / CELL, fx0, fy0, fx1 - fx0, fy1 - fy0);
      }
      v.imageSmoothingEnabled = false;
      if (Chat.busy) { onView(); Chat.drawView(v, (x, y) => toView(...hillPt(x, y))); toWorld(); }   // allies' map pings (chat.js)
      if (Alerts.list.length) { onView(); drawAlertRings(v, (x, y) => toView(...hillPt(x, y))); toWorld(); }   // attack alerts (alerts.js)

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
    if (!isTouch && G) drawArea(ctx);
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
    p.ok = canPlace(team, p.type, p.cx, p.cy, 0, true);   // (R4: by what the side knows)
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
  // (The Rebels: a Radar Truck instead, world.js hasRadar; losing the last one takes the radar off, a new one brings it back.)
  const radarDome = () => G.entities.some((e) => e.alive && e.kind === 'bld' && e.team === G.me && e.type === 'dome' && e.buildT >= 1 && e.sellT <= 0);
  const radarOn = () => !!G && (hasRadar(G.teams[G.me]) || G.seen !== G.fog[G.me]);   // (map view, below: the radar works without a dome)
  let radarWas = null, radarNoise = null;
  // PC HUD: the radar's offline line: why it is down, and how this side brings it back.
  let radarOffEl = null, radarOffSig = '';
  function radarOffBox(on) {
    const box = ui.sidebar.querySelector('.sb-radar');
    if (!radarOffEl) { radarOffEl = document.createElement('div'); radarOffEl.className = 'rd-off'; box.append(radarOffEl); }
    box.classList.toggle('off', !on);
    if (on) return;
    const T = G.teams[G.me], fac = T.faction;
    let head = 'RADAR OFFLINE', how;
    if (G.spectate) how = '';
    else if (noPower(T)) { head = 'NO RADAR'; how = `Build a ${UNIT_DEFS.rtruck ? UNIT_DEFS.rtruck.name : 'Radar Truck'} at the ${nameOf('factory', fac)} to bring the radar online.`; }
    else if (!radarDome()) { head = 'NO RADAR'; how = `Build a ${nameOf('dome', fac)} to bring the radar online.`; }
    else how = `Low power. Build more ${nameOf('power', fac)}s or sell structures to restore the radar.`;
    const sig = head + how;
    if (sig === radarOffSig) return;
    radarOffSig = sig;
    radarOffEl.innerHTML = `<b>${head}</b>${how ? `<span>${how}</span>` : ''}`;
  }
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
    // (a near-neutral colour stays neutral: the Rebels' ivory teammate white, their slate one grey; made vivid, ivory turned ore yellow)
    vivid.set(hex, c = d < 0.12 ? (mx > 0.82 ? '#f2f2ee' : '#9aa0a8') : `hsl(${Math.round(h * 60)},100%,60%)`);
    return c;
  }
  function drawRadar(dt) {
    radarT -= dt;
    if (radarT > 0 || !G) return;
    radarT = !isTouch && alertsOn() && Alerts.list.length ? 0.1 : 0.2;   // (attack pings pulse more smoothly on a computer)
    const Wr = radar.width, Hr = radar.height, k = Wr / MAP, on = radarOn();
    if (radarWas !== null && on !== radarWas && !G.over) eva(on ? 'Radar online' : 'Radar offline');
    radarWas = on;
    lookRadar(on);   // lookfx.js: the steel sidebar's static when the radar comes online
    if (HUD2) radarOffBox(on);
    if (!on && HUD2 && radarIso()) {
      // PC HUD: a quiet dark glass, a faint grid and the map's outer rim (its shape is no secret: every map is the same diamond)
      // in the faction's colour, and a line under it on how to bring the radar back (radarOffBox). Nothing from the map.
      rctx.setTransform(1, 0, 0, 1, 0, 0);
      rctx.fillStyle = '#05080a'; rctx.fillRect(0, 0, Wr, Hr);
      const acc = getComputedStyle(ui.sidebar).getPropertyValue('--f-acc').trim() || '#6a8';
      const step = Math.max(6, Math.round(Hr / 8));
      rctx.globalAlpha = 0.07; rctx.strokeStyle = acc; rctx.lineWidth = 1; rctx.beginPath();
      for (let x = (Wr / 2) % step; x < Wr; x += step) { rctx.moveTo(Math.round(x) + 0.5, 0); rctx.lineTo(Math.round(x) + 0.5, Hr); }
      for (let y = (Hr / 2) % step; y < Hr; y += step) { rctx.moveTo(0, Math.round(y) + 0.5); rctx.lineTo(Wr, Math.round(y) + 0.5); }
      rctx.stroke();
      rctx.globalAlpha = 0.28; rctx.lineWidth = Math.max(1, radarBS() * 0.75); rctx.setLineDash([4 * DPR, 4 * DPR]); rctx.beginPath();
      [[0, 0], [WORLD, 0], [WORLD, WORLD], [0, WORLD]].forEach(([x, y], i) => { const [px, py] = radarPt(x, y, Wr, Hr); rctx[i ? 'lineTo' : 'moveTo'](px, py); });
      rctx.closePath(); rctx.stroke(); rctx.setLineDash([]); rctx.globalAlpha = 1;
      return;
    }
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
    if (radarIso()) { drawRadarIso(Wr, Hr); return; }
    rctx.imageSmoothingEnabled = false;
    rctx.drawImage(miniTerrain, 0, 0, Wr, Hr);
    const RO = fogOre();
    for (let i = 0; i < NCELLS; i++) if (G.seen[i] && oreShown(RO, i)) { rctx.fillStyle = gemShown(RO, i) ? '#a58cff' : '#c9a227'; rctx.fillRect(cellX(i) * k, cellY(i) * k, Math.ceil(k), Math.ceil(k)); }
    const RW = fogWalls();
    if (G.wallN || RW) for (let i = 0; i < NCELLS; i++) if (G.seen[i] && wallId(RW, i)) { rctx.fillStyle = WALL_BY_ID[wallId(RW, i)].gate ? '#d8b024' : '#9a9c98'; rctx.fillRect(cellX(i) * k, cellY(i) * k, Math.ceil(k), Math.ceil(k)); }
    for (const h0 of G.houses || []) {   // village houses: in the colours of the side holding one (R2: as known)
      const h = houseShown(h0);
      if (!h) continue;
      rctx.fillStyle = h.n && G.teams[h.team] ? G.teams[h.team].pal.main : '#b9ab8e';
      rctx.fillRect(h.cx * k, h.cy * k, h.w * k, h.h * k);
    }
    const dot = Math.max(MM_DOT * DPR, k * 1.2), edge = Math.max(1, Math.round(DPR * 0.4));
    for (const e of G.entities.concat(fogGhosts())) {   // (dynamic fog: remembered structures too)
      if (!e.ghost && !visibleToPlayer(e)) continue;
      if (e.kind === 'bld') { rctx.fillStyle = G.teams[e.team].pal.main; rctx.fillRect(e.cx * k, e.cy * k, e.w * k, e.h * k); }
    }
    for (const e of G.entities) {   // units over structures, each with a dark edge
      if (e.kind === 'bld' || !visibleToPlayer(e)) continue;
      const x = Math.round(e.x / CELL * k - dot / 2), y = Math.round(e.y / CELL * k - dot / 2);
      rctx.fillStyle = 'rgba(0,0,0,0.85)'; rctx.fillRect(x - edge, y - edge, dot + 2 * edge, dot + 2 * edge);
      rctx.fillStyle = G.teams[e.team].pal.mini || vividOf(G.teams[e.team].pal.light); rctx.fillRect(x, y, dot, dot);   // (mini: a palette's own minimap colour, kept as it is)
    }
    rctx.drawImage(shroudCanvas, 0, 0, Wr, Hr);
    Chat.drawRadar(rctx, Wr / WORLD, DPR);   // allies' map pings (chat.js)
    drawAlertPings(rctx, (x, y) => [x * Wr / WORLD, y * Hr / WORLD], DPR);   // attack alerts (alerts.js)
    rctx.strokeStyle = '#f2f2ea'; rctx.lineWidth = Math.max(1, DPR);
    rctx.beginPath();   // what the screen shows: a diamond on the map in the iso view
    [[0, 0], [W, 0], [W, H], [0, H]].forEach(([sx, sy], i) => { const p = s2w(sx, sy); rctx[i ? 'lineTo' : 'moveTo'](p.x / CELL * k, p.y / CELL * k); });
    rctx.closePath(); rctx.stroke();
  }

  // The radar on computers (tabbed sidebar, 2026-12-12, Taylor: "fill the available horizontal space ... while preserving the
  // map's correct aspect ratio"): the map drawn as the battlefield shows it, turned 45 degrees and tilted (toView), a diamond
  // 1 / VIEW.F (1.82) times as wide as tall, so it fills the sidebar's width at about the old square's height and the screen's
  // outline is a true rectangle on it. The canvas is that shape (style.css); a square canvas (touch screens, spectating) keeps
  // the square map. The corners round the diamond are the CRT's glass with a faint grid.
  const radarIso = () => radar.width > radar.height * 1.3;
  // PC radar, version C (owner, 2026-12-13, after comparing A, B and C on Copper Bluffs): the compact box, unit markers 2.4 CSS px
  // snapped to backing pixels and a quieter camera rectangle. The whole diamond fits with one scale both ways, centred.
  // Preview for the owner (computers only, not the default): ?radar=shapes draws soldiers as 2 x 2 CSS px squares and every
  // other unit as a 3 x 2 block.
  const RADAR_MK = (() => { try { return !isTouch && new URLSearchParams(location.search).get('radar') === 'shapes' ? 'shapes' : ''; } catch (_) { return ''; } })();
  // Canvas px per view px (the same both ways) and where the diamond's top corner sits (x, y).
  const isoQ = (Wr, Hr) => {
    const q = Math.min(Wr / (WORLD * (VIEW.c + VIEW.s)), Hr / (WORLD * (VIEW.c + VIEW.s) * VIEW.F));
    return [q, q, Wr / 2, (Hr - WORLD * (VIEW.c + VIEW.s) * VIEW.F * q) / 2];
  };
  // World point to radar pixels, and a point in the radar's box (CSS px) back to the world, for either shape.
  function radarPt(x, y, Wr, Hr) {
    if (!radarIso()) return [x / WORLD * Wr, y / WORLD * Hr];
    const [qx, qy, ox, oy] = isoQ(Wr, Hr), [X, Y] = toView(x, y);
    return [ox + X * qx, oy + Y * qy];
  }
  function radarWorld(px, py, w, h) {
    if (!radarIso()) return [px / w * WORLD, py / h * WORLD];
    const [qx, qy, ox, oy] = isoQ(w, h), [x, y] = fromView((px - ox) / qx, (py - oy) / qy);
    return [Math.max(0, Math.min(WORLD, x)), Math.max(0, Math.min(WORLD, y))];
  }
  let radarFlat = null, radarGlass = null;
  function drawRadarIso(Wr, Hr) {
    // The flat map first, a pixel a cell (terrain, ore, walls, houses, structures, the shroud), then turned onto the radar.
    if (!radarFlat || radarFlat.width !== MAP) radarFlat = mkCanvas(MAP, MAP);
    const f = radarFlat.getContext('2d');
    f.imageSmoothingEnabled = false;
    f.drawImage(miniTerrain, 0, 0);
    const FO = fogOre();
    for (let i = 0; i < NCELLS; i++) if (G.seen[i] && oreShown(FO, i)) { f.fillStyle = gemShown(FO, i) ? '#a58cff' : '#c9a227'; f.fillRect(cellX(i), cellY(i), 1, 1); }
    const FW = fogWalls();
    if (G.wallN || FW) for (let i = 0; i < NCELLS; i++) if (G.seen[i] && wallId(FW, i)) { f.fillStyle = WALL_BY_ID[wallId(FW, i)].gate ? '#d8b024' : '#9a9c98'; f.fillRect(cellX(i), cellY(i), 1, 1); }
    for (const h0 of G.houses || []) {
      const h = houseShown(h0);
      if (!h) continue;
      f.fillStyle = h.n && G.teams[h.team] ? G.teams[h.team].pal.main : '#b9ab8e'; f.fillRect(h.cx, h.cy, h.w, h.h);
    }
    for (const e of G.entities.concat(fogGhosts())) if (e.kind === 'bld' && (e.ghost || visibleToPlayer(e))) { f.fillStyle = G.teams[e.team].pal.main; f.fillRect(e.cx, e.cy, e.w, e.h); }
    f.drawImage(shroudCanvas, 0, 0);
    // The glass: made once per size.
    if (!radarGlass || radarGlass.width !== Wr || radarGlass.height !== Hr) {
      radarGlass = mkCanvas(Wr, Hr); const g = radarGlass.getContext('2d'), step = Math.max(6, Math.round(Hr / 8));
      g.fillStyle = '#060c08'; g.fillRect(0, 0, Wr, Hr);
      g.strokeStyle = 'rgba(110,210,130,0.08)'; g.lineWidth = 1; g.beginPath();
      for (let x = (Wr / 2) % step; x < Wr; x += step) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, Hr); }
      for (let y = (Hr / 2) % step; y < Hr; y += step) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(Wr, Math.round(y) + 0.5); }
      g.stroke();
    }
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.drawImage(radarGlass, 0, 0);
    const [qx, qy, ox, oy] = isoQ(Wr, Hr), u = WORLD / MAP;   // canvas px per world px across and down; world px per cell
    rctx.setTransform(VIEW.c * qx * u, VIEW.s * VIEW.F * qy * u, -VIEW.s * qx * u, VIEW.c * VIEW.F * qy * u, ox, oy);
    rctx.imageSmoothingEnabled = true;
    rctx.drawImage(radarFlat, 0, 0);
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    // The map's rim, dim green, like the screen's edge on the battlefield.
    const bs = radarBS();   // backing px per CSS px of the radar's content box
    rctx.strokeStyle = 'rgba(120,220,140,0.35)'; rctx.lineWidth = Math.max(1, bs * 0.75); rctx.beginPath();
    [[0, 0], [WORLD, 0], [WORLD, WORLD], [0, WORLD]].forEach(([x, y], i) => { const [px, py] = radarPt(x, y, Wr, Hr); rctx[i ? 'lineTo' : 'moveTo'](px, py); });
    rctx.closePath(); rctx.stroke();
    // What the screen shows, a rectangle here: under the units, so a formation in view is never covered by its line.
    rctx.beginPath();
    [[0, 0], [W, 0], [W, H], [0, H]].forEach(([sx, sy], i) => { const p = s2w(sx, sy), [px, py] = radarPt(p.x, p.y, Wr, Hr); rctx[i ? 'lineTo' : 'moveTo'](px, py); });
    rctx.closePath();
    // quieter: a thin soft line on a faint dark edge, so it still reads on pale ground and in the shroud
    const lw = Math.max(1, bs * 0.6);
    rctx.strokeStyle = 'rgba(0,0,0,0.45)'; rctx.lineWidth = lw * 2.5; rctx.stroke();
    rctx.strokeStyle = 'rgba(236,240,226,0.62)'; rctx.lineWidth = lw; rctx.stroke();
    // Units: upright markers with a dark edge (Minimap units), in whole backing pixels (bs: backing px per CSS px, the canvas's
    // own scale, so 100%, 125% and 150% Windows scaling each get crisp squares). All the edges first, then all the colours, so
    // a unit's edge never covers a neighbour's colour.
    const edge = Math.max(1, Math.round(bs * 0.5)), px1 = (v) => Math.max(1, Math.round(v * bs));
    const dot = px1(2.4), infW = px1(2), vehW = px1(3), mkH = px1(2), marks = [];
    for (const e of G.entities) {
      if (e.kind === 'bld' || !visibleToPlayer(e)) continue;
      const w = RADAR_MK ? (e.cls === 'inf' ? infW : vehW) : dot, h = RADAR_MK ? mkH : dot;
      const [px, py] = radarPt(e.x, e.y, Wr, Hr);
      marks.push(Math.round(px - w / 2), Math.round(py - h / 2), w, h, e.team);
    }
    rctx.fillStyle = 'rgba(0,0,0,0.8)';
    for (let i = 0; i < marks.length; i += 5) rctx.fillRect(marks[i] - edge, marks[i + 1] - edge, marks[i + 2] + 2 * edge, marks[i + 3] + 2 * edge);
    for (let i = 0; i < marks.length; i += 5) {
      const t = G.teams[marks[i + 4]];
      rctx.fillStyle = t.pal.mini || vividOf(t.pal.light); rctx.fillRect(marks[i], marks[i + 1], marks[i + 2], marks[i + 3]);
    }
    Chat.drawRadar(rctx, (x, y) => radarPt(x, y, Wr, Hr), DPR);
    drawAlertPings(rctx, (x, y) => radarPt(x, y, Wr, Hr), bs);   // attack alerts (alerts.js)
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
  const selR = (d) => (d.wing ? d.size.len / 3 : d.r);   // the size brackets, health bar and taps go by (the carrier is far longer than its radius)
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
        d = rank = Math.max(0, Math.hypot(X - ex, Y - ey) - selR(e.def) * ik);
      }
      if (d <= slop && rank < bd) { bd = rank; best = e; }
    }
    // (dynamic fog: a remembered structure out of sight answers as the structure itself while it still stands, so an attack
    // order on it goes; one since destroyed is not picked, and the tap is an order to the ground there)
    // (R2: a remembered structure out of sight answers as its picture, the same whether it still stands or not: selected, it shows
    // LAST SEEN; ordered at, the units go to where it was seen, world.js fogResolve)
    for (const g of fogGhosts()) {
      if (g.kind !== 'bld') continue;
      const [bx0, by0, bx1, by1] = bldBox(g);
      const d = Math.hypot(Math.max(bx0 - X, 0, X - bx1), Math.max(by0 - Y, 0, Y - by1));
      if (d <= slop && d + 4 < bd) { bd = d + 4; best = g; }
    }
    return best;
  }
  const ownUnits = () => G.selection.filter((e) => e.alive && e.kind === 'unit' && e.team === G.me);
  function select(list) {   // (a member of a squad brings the whole squad: world.js squadMates)
    G.selection = list.some((e) => e && e.sq) ? Array.from(new Set(list.flatMap((e) => (e && e.sq && e.kind === 'unit' ? squadMates(e) : [e])))) : list;
  }
  const producersOfType = (b) => G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === b.team && e.type === b.type && e.sellT <= 0);
  // The building of this type that new units come out of (as spawnUnit picks it).
  const activeProducer = (b) => { const l = producersOfType(b); return l.find((e) => e.primary) || l[l.length - 1]; };
  function marker(x, y, color) { G.effects.push({ type: 'ring', x, y, color, t: 0, life: 0.5 }); }
  // PC test build (PC_PROTO: build-single-file.py --pctest, or ?pcproto=1): the F9 test fight and the readout only. The PC
  // controls it tried out (pixel cursors, button icons, markers, edge scrolling, F6) are on for every computer since 2026.12.03.4.
  // Order confirmations on a computer: a move shows chevrons closing on the spot (art.js 'ordMove'), an attack red brackets
  // closing on the target ('ordAtk'); on a phone the usual ring (marker).
  const PC_PROTO = !!(window.RH_BUILD && RH_BUILD.pctest) || /[?&]pcproto=1/.test(location.search);
  function confirmMark(kind, x, y, target) {
    if (isTouch) return marker(x, y, kind === 'move' ? '#3ed04a' : '#ff4a3a');
    if (kind === 'move') G.effects.push({ type: 'ordMove', x, y, t: 0, life: 0.5 });
    else G.effects.push({ type: 'ordAtk', x, y, r: target && target.def ? Math.max(11, target.kind === 'bld' ? target.w * CELL * 0.5 : (target.def.r || 6) + 5) : 10, t: 0, life: 0.8 });
  }

  let lastTap = null;
  // Attack ground (the ATTACK GROUND button): aimSpan holds the units waiting for the next tap, which orders them to
  // fire at that spot, or at the bridge span there (world.js commandAttackGround).
  let aimSpan = null, spanSig = '', wallArmed = null, aimMove = false;
  let aimDrop = null;   // UNLOAD AT: the loaded naval Transports waiting for the tap that says where to land them
  // units: the hotkey's selection (keys.js 'amove'); null for every unit, as the AUTO picker's Attack move.
  let aimMoveUnits = null;
  function setAimMove(on, units) { if (on) endFix(); aimMove = !!on; aimMoveUnits = on && units && units.length ? units : null; ui.autoBtn.classList.toggle('amove', aimMove); }
  // Repair and Sell modes (computers, PC test build: the REPAIR and SELL buttons under the radar). Repair: each click on a
  // damaged structure of yours starts (or stops) its repair, as many as you like, until the mode is called off. Sell: a
  // click picks a structure (shown with its price), a second click on it within SELL_WAIT sells it, then the mode ends.
  // Esc, a right-click or the lit button again calls a mode off; any other aimed order (attack ground, unload at, attack
  // move, rally, placing, a power) ends it. Both go through setRepair and sellStructure, as the touch panel's buttons.
  const FIX_UI = !isTouch, SELL_WAIT = 2500;
  const HUD_PICK = (() => { try { const v = localStorage.getItem('rh-hud'); return v === 'r3' || v === 'r4' || v === 'old' ? v : null; } catch (_) { return null; } })();
  const HUD2 = FIX_UI && !/[?&]hud=old\b/.test(location.search) && !(HUD_PICK === 'old' && !/[?&]hud=r[34]\b/.test(location.search));
  // The PC HUD, round 4 (2026-12-17; on for every computer since release candidate 2.10, owner 2026-12-20): authored materials
  // (hud/<faction>/, baked by tools/bake-hud.js), illustrated portraits (portraits/; a missing one falls back to the production
  // picture), crew rank titles. Fallbacks: ?hud=r3 (or localStorage 'rh-hud' = 'r3') shows round 3, ?hud=old (or 'old') the HUD as it was.
  // HUD_DEFAULT is the emergency switch: set it to 'r3' in a hotfix to take every computer back to round 3 without other changes.
  const HUD_DEFAULT = 'r4';
  const HUD4 = HUD2 && !/[?&]hud=r3\b/.test(location.search) && (/[?&]hud=r4\b/.test(location.search) || (HUD_PICK || HUD_DEFAULT) === 'r4');   // (the PC HUD, version 2: wide sidebar and the command strip, below; ?hud=old for the HUD as it was)   // (computers: the structure panel, Repair and Sell modes, the tabbed sidebar; on for every computer since 2026.12.04.1)
  let fixMode = null, fixSellAt = 0;
  function endFix() { if (fixMode) setFix(null); }
  function setFix(mode) {
    mode = FIX_UI && G && mode ? mode : null;
    if (mode) { aimSpan = null; aimDrop = null; if (aimMove) setAimMove(false); if (G.place) endPlace(); }
    fixMode = mode; sellArmed = null; selSig = '';
    if (!mode && fixLabel) fixLabel.hidden = true;
    if (!FIX_UI) return;
    ui.repairBtn.setAttribute('aria-pressed', String(mode === 'repair'));
    ui.sellBtn.setAttribute('aria-pressed', String(mode === 'sell'));
    document.body.classList.toggle('fix-repair', mode === 'repair');
    document.body.classList.toggle('fix-sell', mode === 'sell');
    ui.modeTag.hidden = !mode;
    ui.modeTag.dataset.mode = mode || '';
    ui.modeTag.textContent = mode === 'repair' ? 'REPAIR: click your damaged structures \u00b7 Esc or right-click to stop'
      : mode === 'sell' ? 'SELL: click a structure, then click it again to sell \u00b7 Esc or right-click to cancel' : '';
  }
  const fixTarget = (w) => { const e = pick(w.x, w.y, 6 / cam.z); return e && e.kind === 'bld' ? e : null; };
  const canFix = (b) => !!b && b.alive && b.team === G.me && b.buildT >= 1 && b.sellT <= 0 && (b.hp < b.maxHp || b.repairing);
  const canSell = (b) => !!b && b.alive && b.team === G.me && b.type !== 'cy' && b.sellT <= 0;
  const sellValue = (b) => Math.floor(b.def.cost * 0.5 * b.hp / b.maxHp);   // (as world.js pays it)
  const sellReady = (b) => sellArmed === b && b.alive && b.sellT <= 0 && performance.now() - fixSellAt < SELL_WAIT;
  function fixTap(w) {
    const b = fixTarget(w);
    if (fixMode === 'repair') {
      if (!canFix(b)) return { cur: 'invalid', run: () => evaCalm(!b ? 'Click a damaged structure of yours' : b.team !== G.me ? 'Only your own structures can be repaired'
        : b.sellT > 0 ? 'That structure is being sold' : b.buildT < 1 ? 'That structure is still being built' : 'That structure is not damaged', 3) };
      return { cur: 'repair', run: () => { const on = !b.repairing; setRepair(b, on); Sound.play('click'); evaCalm(on ? `Repairing the ${b.def.name}` : 'Repair stopped', 2); } };
    }
    if (!canSell(b)) return { cur: 'invalid', run: () => evaCalm(!b ? 'Click a structure of yours to sell' : b.team !== G.me ? 'Only your own structures can be sold'
      : b.type === 'cy' ? 'The Construction Yard cannot be sold' : 'That structure is already being sold', 3) };
    return { cur: 'sell', run: () => {
      const now = performance.now();
      if (sellReady(b)) {
        if (now - fixSellAt < WALL_SELL_GAP) return;   // (a double click never sells: the confirming click is a click of its own)
        sellStructure(b); if (G.selection.includes(b)) select([]);
        eva('Structure sold'); Sound.play('sell'); setFix(null); return;
      }
      sellArmed = b; fixSellAt = now; selSig = '';
      evaCalm(`Click the ${nameOf(b.type, b.faction)} again to sell it for $${sellValue(b)}`, 3);
    } };
  }
  const WALL_SELL_GAP = 600;   // ms: a second tap on your own wall sooner than this is part of a double tap, not a confirmation
  // A click on the battlefield, in two parts (PC controls, 2026-12-02): resolveTap decides what the click would do and changes
  // nothing ({ cur, run }: cur is the cursor that order shows, run carries it out), so the mouse pointer's cursor (hoverCursor)
  // comes from the very same decision as the click. cur: 'arrow' (select or nothing), 'move', 'harvest' (Ore Trucks to ore),
  // 'attack', 'attackGround' (aimed at a spot or a wall), 'invalid' (refused). Outside the PC test build harvest shows the
  // move cursor and attackGround the attack one.
  // The mouse scheme (computers; Options "Mouse", rh-mouse, review Round 2): MODERN, the default, selects with the left button
  // and orders with the right (move, attack, the contextual actions; a right drag is Smart Area Attack); LEGACY is the
  // classic way, the left button for both and a right click to clear the selection. Both go through resolveTap, so the same
  // commands are given either way. Touch is always the one-finger way (mode 'both').
  let mouseScheme = 'modern';
  try { if (localStorage.getItem('rh-mouse') === 'legacy') mouseScheme = 'legacy'; } catch (_) {}
  const modernMouse = () => mouseScheme === 'modern';
  // A command waiting for its spot (attack move, unload at, attack ground, a ping): called off. True when there was one.
  function cancelAim() {
    if (Chat.armed) { Chat.disarm(); return true; }
    if (aimSpan || aimDrop || aimMove) { aimSpan = null; aimDrop = null; setAimMove(false); selSig = ''; return true; }
    return false;
  }
  const aimArmed = () => !!(Chat.armed || (G && G.place) || fixMode || aimMove || aimDrop || aimSpan);
  function tap(sx, sy, shift, alt, mode) { resolveTap(sx, sy, shift, alt, mode).run(); }
  const NOOP = () => {};
  // mode: 'both' (touch, the legacy mouse: one tap selects or orders), 'select' (the modern left button: picks, and gives a
  // waiting command its spot), 'order' (the modern right button: orders the selection, never selects).
  function resolveTap(sx, sy, shift, alt, mode) {
    if (!G || G.over) return { cur: 'arrow', run: NOOP };
    const sel = mode === 'select', ord = mode === 'order';
    if (ord && (aimArmed() || !canOrder())) return { cur: 'arrow', run: NOOP };   // (a right click calls a waiting command off: pointerdown)
    const w = s2w(sx, sy);
    if (Chat.armed || (alt && Chat.canPing)) return { cur: 'arrow', run: () => Chat.ping(w.x, w.y) };   // a map ping for allies (chat.js)
    if (G.place) return { cur: 'arrow', run: () => placeTap(w) };
    if (fixMode) return fixTap(w);
    if (aimMove) {   // Attack move (picked under the AUTO button): this tap is the spot; one trip, then it is off again
      const units = (aimMoveUnits || G.entities).filter((e) => e.kind === 'unit' && e.team === G.me && canAttackMove(e));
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
    if (engs.length && !sel) {
      const down = spanAt(w.x, w.y), bld = pick(w.x, w.y, (isTouch ? 16 : 6) / cam.z);
      const job = down && !down.alive ? down : bld && bld.kind === 'bld' && engineerJob(engs[0], bld) ? bld : null;
      if (job) {
        const foe = job.kind === 'bld' && hostile(job.team, G.me);
        return act(foe ? 'attack' : 'move', () => {
          commandEngineer(engs, job);
          const rest = ownUnits().filter((u) => !u.def.engineer && (u.def.weapon || u.def.wing));
          if (foe && rest.length) commandAttack(rest, job);
          marker(job.x, job.y, hostile(job.team, G.me) ? '#ffd23e' : '#3ed04a'); Sound.ack('inf');
        });
      }
    }
    const slop = (isTouch ? 16 : 6) / cam.z;
    const e = pick(w.x, w.y, slop);
    const mine = ownUnits();
    // Your own transport under the tap with infantry selected: they board it (it comes down beside them).
    if (!sel && e && e.kind === 'unit' && e.alive && e.team === G.me && (e.def.lift || e.def.apc || e.def.ferry)) {
      const inf = mine.filter((u) => u !== e && boards(u, e));   // (a naval Transport takes vehicles too)
      if (inf.length) return act('move', () => { commandBoard(inf, e); marker(e.x, e.y, '#3ed04a'); Sound.ack('inf'); });
    }
    // A village house under the tap: infantry selected go in (if it is free or yours); your own garrison is selected
    // with nothing else to do; an enemy's is attacked.
    // An abandoned vehicle under the tap (rank.js, Vehicle Seizure) with Salvagers selected: they go and claim it.
    const hk = !e && typeof hulkAt === 'function' && hulkAt(w.x, w.y);
    if (!sel && hk && G.seen[cellOfPos(hk.x, hk.y)]) {
      const sv = mine.filter((u) => u.def.seize);
      if (sv.length) return act('move', () => { commandSeize(sv, hk.id); marker(hk.x, hk.y, '#ebc878'); Sound.ack('inf'); });
    }
    const hh0 = !e && (houseAt(w.x, w.y) || houseAt(w.x, w.y + CELL * 0.8)), hh = hh0 && houseShown(hh0);   // (R2: as known)
    if (hh) {
      const inf = mine.filter((u) => canGarrison(u) && u.inHouse !== hh);
      if (!sel && inf.length && (!hh.n || hh.team === G.me)) {
        if (houseOpen(hh, G.me)) return act('move', () => { commandGarrison(inf, hh); marker(hh.x, hh.y, '#3ed04a'); Sound.ack('inf'); });
        return act('invalid', () => evaCalm('Building full', 3));
      }
      if (hh.n && hh.team === G.me && !ord) return act('arrow', () => { select(garrisonOf(hh)); Sound.play('click'); });
      const able = mine.filter((u) => !u.def.harvester && canTarget(u, hh));
      if (!sel && hh.n && hostile(hh.team, G.me) && able.length) return act('attack', () => { commandAttack(able, hh); marker(hh.x, hh.y, '#ff4a3a'); Sound.ack(able[0].cls === 'inf' ? 'attack' : able[0].cls); });
    }
    // A wall or gate under the tap (and nothing else): an enemy's is attacked by the selected fighters; your own,
    // with nothing selected, is taken down on a second tap for half its price.
    const wc = cellOfPos(Math.max(0, Math.min(WORLD - 1, w.x)), Math.max(0, Math.min(WORLD - 1, w.y)));
    const TW = fogWalls();
    if (!e && (G.wallN || TW) && wallId(TW, wc) && G.seen[wc]) {
      const wd = WALL_BY_ID[wallId(TW, wc)];
      if (hostile(wallTm(TW, wc), G.me) || wallTm(TW, wc) === WALL_NEUTRAL) {   // (the map's own wall belongs to nobody)
        const able = mine.filter((u) => !u.def.harvester && (u.def.weapon || u.def.wing || u.cls === 'air'));
        if (able.length && !sel) return act('attackGround', () => { commandAttackGround(able, w.x, w.y); confirmMark('attack', (cellX(wc) + 0.5) * CELL, (cellY(wc) + 0.5) * CELL); Sound.ack(able[0].cls === 'inf' ? 'attack' : able[0].cls); });
      } else if (G.wallTeam[wc] === G.me && !mine.length && !ord) {
        return act('arrow', () => {
          const now = performance.now();
          if (wallArmed && wallArmed.c === wc && now - wallArmed.t < WALL_SELL_GAP) return;   // a double tap or double click never sells: the second tap must be on its own
          if (wallArmed && wallArmed.c === wc && now - wallArmed.t < 5000) { wallArmed = null; sellWall(G.teams[G.me], cellX(wc), cellY(wc)); Sound.play('click'); }
          else { wallArmed = { c: wc, t: now }; evaCalm(`Tap again to take down this ${wd.gate ? 'Gate' : 'piece'} for $${Math.floor(wd.cost / 2)}`, 5); }
        });
      }
    }
    if (e && e.team === G.me && !sel) {
      if (e.kind === 'bld' && e.type === 'refinery' && mine.length && mine.every((u) => u.def.harvester)) {
        return act('move', () => { for (const u of mine) { u.hs = 'return'; u.dest = null; } marker(e.x, e.y, '#3ed04a'); });
      }
      // Infantry or vehicles selected and your own Tunnel Network clicked (Rebels): into the network (world.js commandRoute).
      const via = e.kind === 'bld' && e.def.route ? mine.filter(routeUnit) : [];
      if (via.length) return act('move', () => { commandRoute(via, e); marker(e.x, e.y, '#3ed04a'); Sound.ack(via[0].cls === 'inf' ? 'inf' : 'veh'); });
      // A carrier short of jets selected and your own Naval Yard tapped: over to it to restock (world.js serviceWing).
      const short = e.kind === 'bld' && !sel ? mine.filter((u) => u.def.wing && u.def.producer === e.type && (u.spare < u.def.wing.stock - u.def.wing.n || u.deck < u.def.wing.n)) : [];
      if (short.length) return act('move', () => { commandMove(short, e.x, e.y); marker(e.x, e.y, '#3ed04a'); Sound.ack('veh'); });
      // Damaged vehicles selected and your own Service Depot tapped: off for repairs.
      const fix = e.kind === 'bld' && e.def.depot ? mine.filter((u) => canService(u) && u.hp < u.maxHp) : [];
      if (fix.length) return act('move', () => { commandRepair(fix, e); marker(e.x, e.y, '#3ed04a'); Sound.ack('veh'); });
    }
    if (e && e.team === G.me && !ord) {
      return act('arrow', () => {
        if (e.kind === 'bld' && e.def.route) evaCalm(routeStatus(G.teams[G.me], e), 3);   // (Rebels: the network's state)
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
    if (mine.length && !sel) {
      if (e && e.team !== undefined && hostile(e.team, G.me)) {
        const able = mine.filter((u) => canTarget(u, e));
        if (able.length) return act('attack', () => { commandAttack(able, e); confirmMark('attack', e.x, e.y - (e.alt || 0), e); Sound.ack(able[0].cls === 'inf' ? 'attack' : able[0].cls); });
      }
      // Ore Trucks alone, over ore you can see: they go to harvest that field (world.js commandMove).
      const oc = cellOfPos(Math.max(0, Math.min(WORLD - 1, w.x)), Math.max(0, Math.min(WORLD - 1, w.y)));
      const harvest = mine.every((u) => u.def.harvester) && oreShown(fogOre(), oc) > 0 && G.seen[oc];
      return act(harvest ? 'harvest' : 'move', () => { commandMove(mine, w.x, w.y); Sound.ack(mine[0].cls); confirmMark('move', w.x, w.y); });
    }
    if (ord) return { cur: 'arrow', run: NOOP };   // (nothing selected: a right click orders nobody)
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
      // (PC test build) repair: a wrench, its open jaw at the hot spot; sell: a gold dollar sign.
      repair: [21, 11, (P) => {
        P.line(6, 27, 18, 15, 's', 4); P.line(7, 25, 17, 15, 'S', 1);
        P.ring(21, 11, 5, 's', 3, (t) => t > 4.9 && t < 6.2); P.ring(21, 11, 5, 'S', 1, (t) => t < 3.3 || t > 4.6);
        P.rect(5, 26, 3, 3, 'W');
      }],
      sell: [16, 16, (P) => {
        P.path([[22, 9], [19, 6.5], [13, 6.5], [10, 9.5], [11, 13], [21, 18], [22, 22], [19, 25.5], [13, 25.5], [9.5, 22.5]], 'y', 3);
        P.line(16, 3, 16, 29, 'y', 2); P.line(15, 4, 15, 8, 'Y', 1);
      }],
      // attack area (Smart Area Attack, a right-drag): the corners of a red box round a small crosshair.
      attackArea: [16, 16, (P) => {
        for (const [x, y, dx, dy] of [[3, 3, 1, 1], [29, 3, -1, 1], [3, 29, 1, -1], [29, 29, -1, -1]]) P.path([[x, y + dy * 7], [x, y], [x + dx * 7, y]], 'r', 2);
        P.line(16, 9, 16, 13, 'r'); P.line(16, 19, 16, 23, 'r'); P.line(9, 16, 13, 16, 'r'); P.line(19, 16, 23, 16, 'r');
        P.rect(15, 15, 2, 2, 'y');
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
  if (!isTouch) for (const n of PIX.names) { const c = PIX.cursor(n); setCursor(n, c.one, c.two, c.hx, c.hy); }
  else if (!isTouch) for (const [name, [body, hx, hy]] of Object.entries(CURSOR_SVG)) {
    const img = new Image();
    img.onload = () => {
      const url = (k) => { const c = document.createElement('canvas'); c.width = c.height = 32 * k; c.getContext('2d').drawImage(img, 0, 0, 32 * k, 32 * k); return c.toDataURL('image/png'); };
      setCursor(name, url(1), url(2), hx, hy);
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`);
  }
  // The command buttons carry the same pictures (computers): ATTACK, ATTACK GROUND, UNLOAD AT.
  const BTN_ICON = { hunt: 'attack', span: 'attackGround', dropat: 'unload' };
  const ICON_ONLY = ['repair', 'sell'];   // (the REPAIR and SELL buttons by the radar)
  if (!isTouch) {
    const st = document.createElement('style');
    st.textContent = Object.values(BTN_ICON).concat(ICON_ONLY).map((n) => { const i = PIX.icon(n); return `.cmd-ico-${n}::before{content:"";display:inline-block;width:16px;height:16px;margin:0 5px -3px 0;image-rendering:pixelated;background:-webkit-image-set(url(${i.one}) 1x,url(${i.two}) 2x) center/16px 16px no-repeat}`; }).join('\n')
      + '\n#selBtns button[aria-pressed="true"].cmd-armed{outline:2px solid #ffd23e;outline-offset:-2px}';
    document.head.append(st);
  }
  // The mouse over the battlefield: each frame the cursor shows what a click there would do now (units move under a still
  // mouse). Not while a button is held (a box or a pan), placing (the ghost shows it) or with the menu up.
  const hover = { in: false, x: 0, y: 0, shift: false, alt: false };
  let cursorNow = '';
  function hoverCursor() {
    let cur = 'arrow';
    // (the modern mouse: with units selected and no command waiting for its spot, the cursor shows what a right click would do)
    if (hover.in && !gesture && G && ui.menu.hidden) cur = resolveTap(hover.x, hover.y, hover.shift, hover.alt, !modernMouse() ? 'both' : !aimArmed() && canOrder() && ownUnits().length ? 'order' : 'select').cur;
    else if (gesture && gesture.type === 'area') cur = 'attackArea';
    if (isTouch) cur = cur === 'harvest' || cur === 'unload' ? 'move' : cur === 'attackGround' ? 'attack' : cur;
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

  // Smart Area Attack (computers; smartattack.js): drag with the right button over enemies and the selected units share
  // them out by what each does best. A right-click that does not move still clears the selection (as before); the drag
  // starts past AREA_DRAG pixels. Esc while dragging calls it off. While dragging: a red box, red brackets on every enemy
  // it would take in (what this side can see: saaEligible), the attack-area cursor. On release: the box flashes, the
  // targets get the attack brackets and the units answer; with no enemy in the box, or none the selection can hurt, a grey
  // box and a word saying so. Options "Assignment lines" (off by default): a faint line from each selected unit on such an
  // order to its target.
  const AREA_DRAG = 12;
  let areaFx = null, areaSaid = '', saaLines = false;   // (areaSaid: the last word given, for tests)
  try { saaLines = localStorage.getItem('rh-saa-lines') === '1'; } catch (_) {}
  function areaRect(g) {
    const v = (sx, sy) => ({ x: cam.x + sx / cam.z, y: cam.y + sy / cam.z });   // (on the view plane, as boxSelect)
    const a = v(Math.min(g.sx, g.ex), Math.min(g.sy, g.ey)), b = v(Math.max(g.sx, g.ex), Math.max(g.sy, g.ey));
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  }
  function areaTargets(g) {
    const r = areaRect(g), out = [];
    for (const e of G.entities) {
      if (!e.alive || (e.kind !== 'unit' && e.kind !== 'bld') || !hostile(G.me, e.team) || !saaEligible(G.me, e)) continue;
      const [x, y] = unitSpot(e);
      const hw = e.kind === 'bld' ? (e.w || 1) * CELL / 2 : 0, hh = e.kind === 'bld' ? (e.h || e.w || 1) * CELL / 2 : 0;   // (a structure: any of it)
      if (x + hw > r.x0 && x - hw < r.x1 && y + hh > r.y0 && y - hh < r.y1) out.push(e);
    }
    return out;
  }
  function areaRelease(g) {
    const r = areaRect(g), now = performance.now(), units = ownUnits(), tg = areaTargets(g);
    const no = (msg) => { areaFx = { ...r, t: now, ok: false, msg }; areaSaid = msg; Sound.play('denied'); };
    if (!units.length) return no('No units selected');
    if (!tg.length) return no('No targets in that area');
    const res = commandAreaAttack(units, tg);   // (a guest: sent to the host, nothing back)
    if (res && !res.assigned) return no('No targets these units can hit');
    areaFx = { ...r, t: now, ok: true };
    const hit = res ? Array.from(new Set(units.filter((u) => u.alive && u.order && u.order.area && u.order.target).map((u) => u.order.target))) : tg;
    for (const t of hit.slice(0, 10)) confirmMark('attack', t.x, t.y - (t.alt || 0), t);
    const u0 = units.find((u) => u.order && u.order.area) || units[0];
    Sound.ack(u0.cls === 'inf' ? 'attack' : u0.cls);
  }
  // Drawn over the battlefield (draw, after the weather), on the screen in device pixels.
  function drawArea(ctx) {
    const k = cam.z * DPR, sp = (e) => { const [x, y] = unitSpot(e); return [(x - cam.x) * k, (y - cam.y) * k]; };
    const corners = (x, y, r, col) => {
      const q = Math.max(3, r * 0.45);
      ctx.strokeStyle = col; ctx.beginPath();
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.moveTo(x + dx * r, y + dy * (r - q)); ctx.lineTo(x + dx * r, y + dy * r); ctx.lineTo(x + dx * (r - q), y + dy * r); }
      ctx.stroke();
    };
    if (saaLines) {
      ctx.save(); ctx.setLineDash([4 * DPR, 4 * DPR]); ctx.lineWidth = DPR; ctx.strokeStyle = 'rgba(255,80,60,0.55)'; ctx.beginPath();
      for (const u of ownUnits()) {
        const t = u.order && u.order.area && u.order.target;
        if (!t || !t.alive || !visibleToPlayer(t)) continue;
        const [ax, ay] = sp(u), [bx, by] = sp(t); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      }
      ctx.stroke(); ctx.restore();
    }
    if (gesture && gesture.type === 'area') {
      const x = Math.min(gesture.sx, gesture.ex) * DPR, y = Math.min(gesture.sy, gesture.ey) * DPR, w = Math.abs(gesture.ex - gesture.sx) * DPR, h = Math.abs(gesture.ey - gesture.sy) * DPR;
      ctx.fillStyle = 'rgba(255,48,36,0.13)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#ff4a3a'; ctx.lineWidth = DPR; ctx.strokeRect(x + 0.5, y + 0.5, w, h);
      ctx.lineWidth = 2 * DPR;
      const tg = areaTargets(gesture);
      for (const t of tg) { const [tx, ty] = sp(t); corners(tx, ty, (t.kind === 'bld' ? (t.w || 1) * CELL * 0.5 : (t.def.r || 6) + 4) * k, '#ff4a3a'); }
      ctx.font = `bold ${11 * DPR}px sans-serif`; ctx.textBaseline = 'bottom'; ctx.fillStyle = tg.length ? '#ffd0c4' : '#c9c7bb';
      ctx.fillText(tg.length ? `${tg.length} target${tg.length > 1 ? 's' : ''}` : 'No targets', x + 3 * DPR, y - 2 * DPR);
    }
    if (areaFx) {
      const age = (performance.now() - areaFx.t) / 1000, life = areaFx.msg ? 1.4 : 0.6;
      if (age > life) { areaFx = null; return; }
      const a = 1 - age / life, x = (areaFx.x0 - cam.x) * k, y = (areaFx.y0 - cam.y) * k, w = (areaFx.x1 - areaFx.x0) * k, h = (areaFx.y1 - areaFx.y0) * k;
      ctx.globalAlpha = a; ctx.lineWidth = 2 * DPR; ctx.strokeStyle = areaFx.ok ? '#ff4a3a' : '#a9a79c';
      const grow = (1 - a) * 4 * DPR; ctx.strokeRect(x - grow, y - grow, w + 2 * grow, h + 2 * grow);
      if (areaFx.ok) { ctx.fillStyle = 'rgba(255,48,36,0.18)'; ctx.fillRect(x, y, w, h); }
      if (areaFx.msg) {
        ctx.font = `bold ${12 * DPR}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3 * DPR; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(areaFx.msg, x + w / 2, y + h / 2);
        ctx.fillStyle = '#f2f0e4'; ctx.fillText(areaFx.msg, x + w / 2, y + h / 2); ctx.textAlign = 'left';
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------------------
  // Structure placement
  // ---------------------------------------------------------------------------
  function beginPlace(type) {
    endFix();
    G.place = { type };
    select([]);
    const d = BUILD_DEFS[type];
    ui.placeText.textContent = placeHint(d);
    ui.placeOk.hidden = !isTouch;
    ui.placebar.hidden = false;
    refreshPlaceBtn();
  }
  // Airfield powers use the same bar: the first tap aims, a second tap (or LAUNCH) calls it in.
  function beginTarget(key) {
    endFix();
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
    endFix();
    G.place = { rally: b };
    ui.placeText.textContent = `${isTouch ? 'Tap' : 'Click'} where new units from this ${nameOf(b.type, b.faction)} should go`;
    ui.placeOk.hidden = true;
    ui.placebar.hidden = false;
  }
  // Walls and gates: the first tap is where the line starts, the next where it ends (tap again to move the end),
  // then BUILD. The bar says how many pieces can stand and what they cost. It stays in wall mode for the next line.
  function beginWall(kind) {
    endFix();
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
    G.place.ok = canPlace(G.teams[G.me], G.place.type, G.place.cx, G.place.cy, 0, true);   // (R4: by what the side knows)
    // Structures stand only on level ground (world.js levelSite): say so when the slope is what refuses this spot.
    ui.placeText.textContent = !G.place.ok && !d.water && !levelSite(G.place.cx, G.place.cy, d.w, d.h) ? 'The ground is not level here: structures need flat ground (high or low)' : placeHint(d);
    refreshPlaceBtn();
  }
  function placeHint(d) { return `${isTouch ? 'Tap' : 'Click'} ${d.water ? 'open water' : 'level ground'} near your base to place the ${d.name}`; }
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
    if (placeStructure(G.teams[G.me], p.type, p.cx, p.cy)) endPlace(); else if (canPlace(G.teams[G.me], p.type, p.cx, p.cy, 0, true)) { say(G.me, 'Cannot build there'); p.ok = false; refreshPlaceBtn(); }   // (R4: something it did not know of stands there)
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
  const PAN_IDS = ['panUp', 'panDown', 'panLeft', 'panRight'];   // (keys.js: their keys, W A S D and the arrows by default)
  const isPanKey = (k) => PAN_IDS.includes(Keys.action(k));
  const panHeld = () => PAN_IDS.some((id) => Keys.held(id, keys));
  let panFrom = 0, panT = 0;   // when the pan under way began (0: none), and when it last moved (performance.now)
  // One step of panning, each frame and once more as a pan key is let go: the time since the last step (or since the key
  // went down, if later), so the view moves exactly as long as the key is held, whatever the frame rate: a pan starts with
  // the press, stops with the release, and a tap after a slow frame does not leap. (Capped at 0.5 s: a stall.) The same on a
  // diagonal; screen pixels a second at every zoom. Not under the menu. Edge scrolling (PC test build) adds its direction.
  function panStep(now) {
    let px = 0, py = 0;
    if (G && !G.paused && ui.menu.hidden) {
      px = (Keys.held('panRight', keys) ? 1 : 0) - (Keys.held('panLeft', keys) ? 1 : 0);
      py = (Keys.held('panDown', keys) ? 1 : 0) - (Keys.held('panUp', keys) ? 1 : 0);
      const ed = edgeDir();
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
  // Edge scrolling (computers; Options "Edge scroll", rh-edge-scroll, on by default): the pointer within EDGE_PX of an outer
  // edge of the game (gameRect: the battlefield, the top strip and the sidebar together, so the window in a browser tab, in
  // an embedded frame or in full screen) pans that way, the four sides and the corners alike (no wait, the same PAN_SPEED).
  // The seam between the battlefield and the sidebar is not an edge. Over a control (a production card, a tab, the radar,
  // a support power, a button) only the outermost EDGE_GUTTER pixels pan, so using the sidebar leaves the view still.
  // The pointer is followed over the whole page (edgePtr), not only the battlefield. Off with the menu open, the window
  // in the background or the pointer out of it, and while a button is held (a drag, middle-mouse panning).
  const EDGE_PX = 10, EDGE_GUTTER = 3;
  const EDGE_CTRL = 'button, a[href], input, select, textarea, [role="button"], [data-type], [data-pin], [data-more], .cameo, #radar, .pw-more, #sbTip';
  let edgeOn = true, winFocus = document.hasFocus();
  const edgePtr = { in: false, x: 0, y: 0, ctrl: false };
  try { edgeOn = localStorage.getItem('rh-edge-scroll') !== '0'; } catch (_) {}
  window.addEventListener('focus', () => { winFocus = true; });
  window.addEventListener('blur', () => { winFocus = false; edgePtr.in = false; });
  const edgeTrack = (e) => {
    if (e.pointerType !== 'mouse') return;
    edgePtr.in = true; edgePtr.x = e.clientX; edgePtr.y = e.clientY;
    edgePtr.ctrl = !!(e.target && e.target.closest && e.target.closest(EDGE_CTRL));
  };
  window.addEventListener('pointermove', edgeTrack, true);
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { winFocus = true; edgeTrack(e); } }, true);
  // Out of the page (the pointer crossed the window's or the frame's edge): no relatedTarget.
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && !e.relatedTarget) edgePtr.in = false; });
  document.documentElement.addEventListener('mouseleave', () => { edgePtr.in = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) edgePtr.in = false; });
  // The game's bounds on the page, in client pixels: the battlefield, the top strip and the sidebar together.
  function gameRect() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const el of [canvas, $('topstrip'), $('sidebar')]) {
      if (!el || el.hidden) continue;
      const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue;
      x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom);
    }
    const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
    return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(vw, x1), y1: Math.min(vh, y1) };
  }
  function fieldRect() {
    const r = canvas.getBoundingClientRect(), top = $('topstrip'), side = $('sidebar');
    let x0 = 0, y0 = 0, x1 = r.width, y1 = r.height, hudL = false, hudT = false, hudR = false;
    if (top && !top.hidden) { const b = top.getBoundingClientRect(); if (b.height && b.bottom > r.top) { y0 = Math.max(y0, b.bottom - r.top); hudT = true; } }
    if (side && !side.hidden) { const b = side.getBoundingClientRect(); if (b.width && b.left < r.right && b.left > r.left + r.width / 2) { x1 = Math.min(x1, b.left - r.left); hudR = true; } }
    return { x0, y0, x1, y1, hudL, hudT, hudR };
  }
  function edgeDir() {
    if (isTouch || !edgeOn || !edgePtr.in || !winFocus || document.hidden || gesture || !G) return [0, 0];
    const g = gameRect(), x = edgePtr.x, y = edgePtr.y, z = edgePtr.ctrl ? EDGE_GUTTER : EDGE_PX;
    if (x < g.x0 || x >= g.x1 || y < g.y0 || y >= g.y1) return [0, 0];
    return [x < g.x0 + z ? -1 : x >= g.x1 - z ? 1 : 0, y < g.y0 + z ? -1 : y >= g.y1 - z ? 1 : 0];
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
  // A right drag let go over the sidebar or the radar: the browser's menu must not open there either.
  let rightT = -1e9;
  document.addEventListener('contextmenu', (e) => { if (gesture || performance.now() - rightT < 600) e.preventDefault(); }, true);
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    // The first finger of a new touch: nothing else can be down, so anything still held is stale.
    if (e.isPrimary) resetPointers();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (e.pointerType === 'mouse') {
      if (e.button === 2) {
        rightT = performance.now();
        if (fixMode) setFix(null); else if (G && G.place) endPlace();
        else if (G && modernMouse() && cancelAim()) { /* a waiting command called off: nothing else from this click */ }
        else if (G) {   // a drag: Smart Area Attack (on the battlefield only, not under the HUD); a click: clear the selection, on release
          const f = fieldRect();
          if (canOrder() && p.x >= f.x0 && p.x < f.x1 && p.y >= f.y0 && p.y < f.y1) gesture = { type: 'maybeArea', id: e.pointerId, sx: p.x, sy: p.y, ex: p.x, ey: p.y, moved: false };
          else if (!modernMouse()) select([]);   // (modern: a right click on the HUD's part of the view orders nothing)
        }
        return;
      }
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
    if (gesture.type === 'maybeArea' || gesture.type === 'area') {   // (Smart Area Attack: kept to the battlefield, never over the sidebar or radar)
      const f = fieldRect();
      gesture.ex = Math.max(f.x0, Math.min(f.x1 - 1, p.x)); gesture.ey = Math.max(f.y0, Math.min(f.y1 - 1, p.y));
      if (gesture.type === 'maybeArea' && Math.hypot(p.x - gesture.sx, p.y - gesture.sy) > AREA_DRAG) { gesture.type = 'area'; gesture.moved = true; }
      return;
    }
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
    if (g.type === 'area') { if (canOrder()) areaRelease(g); }
    else if (g.type === 'maybeArea') { if (modernMouse()) { if (canOrder()) tap(g.sx, g.sy, e.shiftKey, e.altKey, 'order'); } else select([]); }
    else if (g.type === 'box' && g.moved) boxSelect(g.sx, g.sy, g.ex, g.ey, g.shift);
    else if (!g.moved) tap(g.sx, g.sy, g.shift, g.alt, e.pointerType === 'mouse' && modernMouse() ? 'select' : 'both');
  }
  canvas.addEventListener('pointerup', (e) => endPointer(e, false));
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover.in = false; });
  canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e), w = { x: cam.x + p.x / cam.z, y: cam.y + p.y / cam.z };   // (on the view plane)
    cam.z = wheelZ(cam.z, Math.sign(-e.deltaY));
    cam.x = w.x - p.x / cam.z; cam.y = w.y - p.y / cam.z;
    clampCam();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // Keys (keys.js: one list of actions and their keys, shared with Options → Controls and the Field Manual). Nothing fires
  // while typing in a text field (chat, names) or while the Controls page waits for a key (it takes the key first), and no
  // action fires with Ctrl, Alt or Cmd held (Ctrl+1..9 is the control groups').
  window.addEventListener('keydown', (e) => {
    if (!G || Keys.capturing || (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]'))) return;   // typing, not commanding
    const k = Keys.norm(e);
    // A key held down repeats: only panning goes on while it is held; every other action is one press, once (holding Q
    // arms Attack move once, holding 1 picks group 1 without counting as the double press that moves the view).
    // A repeat keeps the first press's rules: no panning with Ctrl, Alt or Cmd held; Ctrl+1..9 stays the groups' key.
    if (e.repeat && Keys.NEW) {   // (PC test build; production as before)
      const mod = e.ctrlKey || e.metaKey || e.altKey, act = Keys.action(k);
      if (!mod && PAN_IDS.includes(act)) { if (!keys.has(k) && !panHeld()) panFrom = performance.now(); keys.add(k); }
      else if ((Keys.group(e) && !e.altKey && !e.metaKey) || (!mod && act)) e.preventDefault();
      return;
    }
    const grp = Keys.NEW ? Keys.group(e) : 0;
    if (grp && !e.altKey && !e.metaKey) { if (canOrder()) { e.preventDefault(); ctrlGroup(grp, e.ctrlKey); } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = Keys.action(k);
    if (PAN_IDS.includes(act) && !keys.has(k) && !panHeld()) panFrom = performance.now();   // (a pan starts now, not a frame back)
    keys.add(k);
    if (act === 'cancel') {
      if (gesture && (gesture.type === 'area' || gesture.type === 'maybeArea')) gesture = { type: 'dead' };   // (a Smart Area Attack drag called off)
      else if (Chat.armed) Chat.disarm();
      else if (TABS_ON && moreOpen) openMore(false);
      else if (fixMode) setFix(null);
      else if (Keys.NEW && (aimSpan || aimDrop || aimMove)) { aimSpan = null; aimDrop = null; setAimMove(false); selSig = ''; }
      else if (G.place) endPlace(); else select([]);
    }
    else if (act === 'home') { const cy = G.entities.find((b) => b.team === G.me && b.type === 'cy') || buildingsOf(G.me)[0] || mcvsOf(G.me)[0]; if (cy) centerOn(cy.x, cy.y); }
    else if (act === 'pause') { e.preventDefault(); togglePause(); }
    else if (act === 'speed') { e.preventDefault(); const o = ['slow', 'normal', 'fast']; panPref = o[(o.indexOf(panPref) + 1) % 3]; try { localStorage.setItem('rh-pan-speed', panPref); } catch (_) {} }
    else if (act === 'testFight' && PC_PROTO) { e.preventDefault(); testFight(); }
    else if (act === 'alert') { if (ui.menu.hidden) jumpAlert(); }
    else if (act && ORDER_KEYS.includes(act) && canOrder()) { e.preventDefault(); orderKey(act); }
  });
  // The order keys (keys.js): the same paths as the command buttons, and only when that button is offered for the selection
  // (selButtons); Attack move as the AUTO picker's (the selection's units, or every unit with none selected); Select all
  // on screen as a drag box over the whole battlefield (boxSelect).
  const ORDER_KEYS = ['stop', 'guard', 'amove', 'span', 'dropat', 'selScreen', 'stance', 'release'];
  const canOrder = () => G && !G.over && ui.menu.hidden && !G.spectate && !(typeof Replay === 'object' && Replay.playing);
  function orderKey(act) {
    if (act === 'selScreen') { const f = fieldRect(); boxSelect(f.x0, f.y0, f.x1, f.y1, false); return; }
    if (act === 'amove') {
      if (aimMove) { setAimMove(false); evaCalm('Attack move cancelled', 3); return; }
      const mine = ownUnits().filter(canAttackMove);
      if (ownUnits().length && !mine.length) return;   // (a selection with nothing that can attack-move: nothing to do)
      setAimMove(true, mine);
      evaCalm(mine.length ? 'Click the map: the selected units attack-move there' : 'Click the map: every unit attack-moves there', 5);
      return;
    }
    if (selButtons().some((b) => b[0] === act)) runSelAct(act);
  }
  // Control groups (Ctrl+1..9 keeps the selection, 1..9 picks it again, twice within GROUP_DOUBLE_MS centres the view on it).
  // G.ctrlGroups: ids (plain data: kept in a save; a guest's copy keeps each id's entity). Dead units and anything no
  // longer this side's are dropped when the group is picked.
  const GROUP_DOUBLE_MS = 400;
  let lastGroup = 0, lastGroupT = 0;
  function ctrlGroup(n, assign) {
    const gs = G.ctrlGroups || (G.ctrlGroups = {});
    const mine = (e) => e && e.alive && e.team === G.me && !(e.kind === 'unit' && e.def.scripted);
    if (assign) { gs[n] = G.selection.filter(mine).map((e) => e.id); lastGroup = 0; evaCalm(gs[n].length ? `Group ${n} set` : `Group ${n} cleared`, 1); return; }
    const l = (gs[n] || []).map((id) => G.byId.get(id)).filter(mine);
    gs[n] = l.map((e) => e.id);
    if (!l.length) return;
    const now = performance.now(), again = lastGroup === n && now - lastGroupT < GROUP_DOUBLE_MS;
    lastGroup = again ? 0 : n; lastGroupT = now;
    select(l);
    if (again) { const units = l.filter((e) => e.kind === 'unit'), c = units.length ? units : l; centerOn(c.reduce((s, e) => s + e.x, 0) / c.length, c.reduce((s, e) => s + e.y, 0) / c.length); }
  }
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
    const k = Keys.norm(e);
    if (G && isPanKey(k) && keys.has(k)) { panStep(performance.now()); clampCam(); }   // (the last stretch, up to the release)
    keys.delete(k);
  });
  window.addEventListener('blur', () => keys.clear());

  let radarDrag = false, radarAim = null;
  function radarJump(e, press) {
    if (!radarOn()) return;
    const at = radarAt(e);
    if (!at) return;
    // A press on an attack ping (within about 9 CSS px on the radar) goes to its incident exactly.
    if (press && alertsOn()) { const inc = Alerts.near(at[0], at[1], 9 * WORLD / Math.max(60, radarBox().width)); if (inc) { radarAim = [inc.x, inc.y]; goAlert(inc); return; } }
    radarAim = at;   // (before the camera's clamp: test hook)
    centerOn(...at);
  }
  radar.addEventListener('pointerdown', (e) => {
    if (G && radarOn() && (Chat.armed || (e.altKey && Chat.canPing))) {   // a ping on the radar (chat.js)
      e.preventDefault(); const at = radarAt(e); if (at) Chat.ping(...at); return;
    }
    e.preventDefault(); radarDrag = true; try { radar.setPointerCapture(e.pointerId); } catch (_) {} radarJump(e, true); });
  radar.addEventListener('pointermove', (e) => { if (radarDrag) radarJump(e); });
  radar.addEventListener('pointerup', () => { radarDrag = false; });
  radar.addEventListener('pointercancel', () => { radarDrag = false; });
  // Computers: the drag also ends when the radar loses the pointer (it collapsed, or the capture was taken), so a later move over
  // the radar shown again does nothing until a new press.
  if (!isTouch) radar.addEventListener('lostpointercapture', () => { radarDrag = false; });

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
  let cameoSig = { L: '', R: '', T: '', P: '' };
  const cameoEls = new Map();
  const UNIT_ORDER = ['infantry', 'vehicle', 'heli', 'jet', 'naval'];
  function stripTypes(team, side) {
    if (side === 'L') {
      // (a Route Post power, Forward Exit or Tunnel Reinforcements, shows greyed once bought, before the pair is built: Taylor, 2026-12-12)
      const powers = Object.keys(POWERS).filter((k) => hasPower(team, k) && (powerBase(team, k) || powerNeeds(k) === 'route')).map((k) => 'pw:' + k)   // (each from its own building; General Rank: once bought, rank.js)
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

  // Computers, PC test build (TABS_ON): one grid of two columns under four tabs, Red Alert 2 style, in place of the two
  // columns: Build (structures), Defense (defences and walls), Infantry, Vehicles (vehicles, aircraft and ships, under a
  // heading for each place they are built). Support powers in a row of their own under the grid, whatever the tab. The
  // same lists (stripTypes), queues, cards, states and clicks as the columns: a tab only chooses which cards are drawn, so
  // switching never touches production or placing. A tab whose structure is ready to place shows a small READY mark; a
  // tab with something under way shows its progress along its foot. The tabs carry words, not pictures (owner, 2026-12-04).
  const TABS_ON = FIX_UI, VEH_CATS = ['vehicle', 'heli', 'jet', 'naval'];
  let tab = 'build';
  const tabScroll = {}, tabBtns = [...ui.tabBar.querySelectorAll('[data-tab]')];
  function tabTypes(team, t) {
    const pw = (k) => k.startsWith('pw:') || k.startsWith('as:');
    if (t === 'powers') return stripTypes(team, 'L').filter(pw);
    if (t === 'build' || t === 'defense') return stripTypes(team, 'L').filter((k) => (k.startsWith('wl:') ? t === 'defense' : !pw(k) && catOf(k) === (t === 'build' ? 'structure' : 'defense')));
    const units = stripTypes(team, 'R');
    if (t === 'infantry') return units.filter((k) => UNIT_DEFS[k].cat === 'infantry');
    const veh = units.filter((k) => VEH_CATS.includes(UNIT_DEFS[k].cat)), out = [];
    for (const p of [...new Set(veh.map((k) => UNIT_DEFS[k].producer))]) out.push('hd:' + ((BUILD_DEFS[p] && nameOf(p, team.faction)) || p), ...veh.filter((k) => UNIT_DEFS[k].producer === p));
    return out;
  }
  const tabEmpty = (team, t) => (t === 'infantry' ? 'Build a Barracks' : t === 'vehicles' ? 'Build a War Factory' : hasBuilt(team, 'cy') ? 'Nothing to build yet' : mcvsOf(team.id).length ? 'Deploy your Construction Yard' : 'Construction Yard lost');
  // A tab's queue: '' (idle), 'busy', 'hold' or 'ready' (a structure to place), and its progress.
  function tabState(team, t) {
    if (t === 'build' || t === 'defense') {
      const q = team.queues[t === 'build' ? 'structure' : 'defense'];
      if (!q) return ['', 0];
      if (q.ready) warmBuild(q.type, team.faction);   // (as the card would: the ghost ready to show)
      return [q.ready ? 'ready' : q.stalled || !available(team, q.type) ? 'hold' : 'busy', q.progress];
    }
    for (const c of t === 'infantry' ? ['infantry'] : VEH_CATS) {
      const cur = (team.queues[c] || []).length ? activeItem(team, c) : null;
      if (cur) return [cur.stalled ? 'hold' : 'busy', cur.progress];
    }
    return ['', 0];
  }
  function setTab(t) {
    if (t === tab) return;
    tabScroll[tab] = ui.tabGrid.scrollTop;
    tab = t; cameoSig.T = ''; hudT = 0;
    for (const b of tabBtns) b.setAttribute('aria-selected', String(b.dataset.tab === t));
  }
  function updateTabs(team) {
    const types = tabTypes(team, tab), sig = tab + ':' + types.join();
    if (sig !== cameoSig.T) {
      const same = cameoSig.T.startsWith(tab + ':'), top = ui.tabGrid.scrollTop;
      cameoSig.T = sig; rebuildStrip(team, 'T', types, ui.tabGrid, tabEmpty(team, tab));
      ui.tabGrid.scrollTop = same ? top : tabScroll[tab] || 0;
    }
    updateTray(team);
    for (const b of tabBtns) {
      const [st, p] = tabState(team, b.dataset.tab);
      if ((b.dataset.st || '') !== st) b.dataset.st = st;
      b.style.setProperty('--p', p || 0);
    }
  }
  // The support powers' tray (the tabbed sidebar, owner 2026-12-04): a fixed row of TRAY_SLOTS slots above AUTO. Every
  // power fits while there are no more than TRAY_SLOTS; past that the last slot is MORE, which opens a compact panel above
  // the tray (over the grid, not moving it) listing every power. Pinned powers (the pin on a slot or in the panel, kept on
  // this device under PIN_KEY) take the first slots in the order they were pinned, the rest follow in their usual order:
  // the order never depends on charge, so nothing moves as cooldowns run. MORE carries "n ready" when powers it hides are
  // ready. A tooltip beside the sidebar (tipShow) says what a power does, what it targets and whether it is ready,
  // charging (how far, how long) or missing something it needs.
  const TRAY_SLOTS = 4, PIN_KEY = 'rh-power-pins';
  const POWER_TIP = {
    spy: ['Flies a spy plane over the map and uncovers the area for a while.', 'Any spot on the map.'],
    para: ['Drops a squad of paratroopers who fight where they land.', 'Open ground anywhere on the map.'],
    bomb: ['Bombers drop a line of heavy bombs across the target.', 'A spot on the map: anything under the line is hit.'],
    cas: ['Ground-attack planes fire missiles and cannon at enemy vehicles.', 'Enemy vehicles round the spot you pick.'],
    assault: ['Transport helicopters fly idle infantry from a Barracks into battle.', 'The spot where the troops should land.'],
    barrage: ['After a 3 s warning, artillery shells fall across the marked area.', 'Any spot: everything in the ring is hit, yours too if hostile fire reaches it.'],
    saturate: ['After a 5 s warning, a long barrage falls on a wide area for 20 s.', 'Any spot: the ring shows where.'],
    erepair: ['Your vehicles in the area mend over 6 s.', 'Your own vehicles round the spot.'],
    fieldshop: ['Your vehicles in the area mend 30% over 15 s.', 'Your own vehicles round the spot.'],
    suppress: ['After a 3 s warning, enemy defences in the area stop firing for 12 s.', 'Enemy defences you know of round the spot.'],
    tunnel: ['Militia come up out of a tunnel after its 2.2 s cue. They take no places in the network.', 'One of your tunnels.'],
    fwdexit: ['Opens a temporary tunnel on your network for 45 s: bring units out of it.', 'Ground you have uncovered, away from enemy structures.'],
    screen: ['Hides up to 4 of your units near the spot for 5 s, until they fire.', 'Your own units round the spot.'],
  };
  let powerPins = [];
  try { const v = JSON.parse(localStorage.getItem(PIN_KEY) || '[]'); if (Array.isArray(v)) powerPins = v.filter((k) => typeof k === 'string').slice(0, TRAY_SLOTS - 1); } catch (_) {}
  function savePins() { try { localStorage.setItem(PIN_KEY, JSON.stringify(powerPins)); } catch (_) {} }
  function togglePin(type) {
    const i = powerPins.indexOf(type);
    if (i >= 0) powerPins.splice(i, 1);
    else if (powerPins.length >= TRAY_SLOTS - 1) { evaCalm(`${TRAY_SLOTS - 1} powers pinned. Unpin one first`, 3); return; }
    else powerPins.push(type);
    savePins(); cameoSig.P = ''; hudT = 0; Sound.play('click');
  }
  const trayOrder = (list) => { const pins = powerPins.filter((k) => list.includes(k)); return pins.concat(list.filter((k) => !pins.includes(k))); };
  function powerIsReady(team, type) { return type.startsWith('as:') ? typeof assaultPlan(team) !== 'string' : powerReady(team, type.slice(3)); }
  const PIN_SVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1h4v1l-.6.4V5l1.6 1.4V7H5.5v2.6L5 10l-.5-.4V7H2v-.6L3.6 5V2.4L3 2z"/></svg>';
  let tipEl = null, tipFor = null;
  // [name, what it does, what it targets, status, ok]
  function tipText(type) {
    const team = G && G.teams[G.me];
    if (!team) return null;
    if (type.startsWith('as:')) {
      const plan = assaultPlan(team), ok = typeof plan !== 'string';
      return [ASSAULT.name, ...POWER_TIP.assault, ok ? 'Ready: click, then pick the spot' : plan === 'heli' ? 'Needs a transport helicopter' : `Needs ${ASSAULT_MIN} idle infantry by a Barracks`, ok];
    }
    const key = type.slice(3), d = POWERS[key];
    if (!d) return null;
    let [does, aim] = POWER_TIP[key] || [d.does || '', d.target || ''];   // (a power without words here may bring its own)
    if (key === 'para') does += ` Your drop: ${paraDropText(team)}.`;   // (now → after the next tier)   // (the real count: tiers and the Airborne division, rank.js)
    if (!powerBase(team, key)) return [d.name, does, aim, powerNeeds(key) === 'route' ? 'Needs a Tunnel Network' : `Needs ${nameOf(powerNeeds(key), team.faction)}`, false];
    if (!hasPower(team, key)) return [d.name, does, aim, genActive(team) && genPowerNode(team, key) ? 'Unlock it with a General Rank point' : 'Needs its upgrade', false];
    if (powerReady(team, key)) return [d.name, does, aim, 'Ready: click, then pick the spot', true];
    const pen = (team.powerPen && team.powerPen[key]) || 0, full = d.charge + pen, have = Math.max(0, (team.powers[key] || 0) + pen);
    const left = Math.max(0, Math.ceil((full - have) / (team.low ? 0.5 : 1)));
    return [d.name, does, aim, `Charging ${Math.floor((have / full) * 100)}%, ready in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}${team.low ? ' (low power: half speed)' : ''}`, false];
  }
  function tipShow(btn) {
    const lines = btn.isConnected && tipText(btn.dataset.type);
    if (!lines) { tipHide(); return; }
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'sbTip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    tipFor = btn;
    const pinned = powerPins.includes(btn.dataset.type);
    const html = `<b>${lines[0]}</b><span>${lines[1]}</span><span class="tg"><i>Target:</i> ${lines[2]}</span><em data-ok="${lines[4]}">${lines[3]}</em><small>${pinned ? 'Pinned to tray' : 'Not pinned: pin it to keep it in the tray'}</small>`;
    if (tipEl.innerHTML !== html) tipEl.innerHTML = html;
    tipEl.hidden = false;
    const r = btn.getBoundingClientRect(), side = ui.sidebar.getBoundingClientRect();
    tipEl.style.left = Math.round(side.left - tipEl.offsetWidth - 8) + 'px';
    tipEl.style.top = Math.round(Math.max(4, Math.min(window.innerHeight - tipEl.offsetHeight - 4, r.top + r.height / 2 - tipEl.offsetHeight / 2))) + 'px';
  }
  function tipHide() { tipFor = null; if (tipEl) tipEl.hidden = true; }
  // The panel MORE opens: every power, its state, and a pin each.
  let moreEl = null, moreOpen = false, moreSig = '';
  function moreBtn() { return ui.powerRow.querySelector('[data-more]'); }
  function openMore(on) {
    moreOpen = !!on;
    if (!moreEl) {
      moreEl = document.createElement('div'); moreEl.id = 'powerMore'; moreEl.className = 'pw-more'; moreEl.setAttribute('role', 'dialog'); moreEl.setAttribute('aria-label', 'All powers');
      document.body.appendChild(moreEl);
      moreEl.addEventListener('click', (e) => {
        const pin = e.target.closest('[data-pin]'); if (pin) { togglePin(pin.dataset.pin); return; }   // (a pin changes the pin, nothing else)
        const use = e.target.closest('[data-type]'); if (!use || !G) return;
        // A ready power: the panel closes as its targeting starts, leaving the battlefield clear for the target click. One
        // still charging: the panel stays open (cameoAction says it is not ready yet).
        if (powerIsReady(G.teams[G.me], use.dataset.type)) { openMore(false); tipHide(); }
        cameoAction(use.dataset.type);
      });
      moreEl.addEventListener('contextmenu', (e) => { e.preventDefault(); const row = e.target.closest('[data-type]'); if (row) cameoCancel(row.dataset.type); });
      moreEl.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-type]'); if (b && e.pointerType !== 'touch') tipShow(b); else if (!b) tipHide(); });
      moreEl.addEventListener('pointerleave', tipHide);
    }
    moreEl.hidden = !moreOpen; moreSig = '';
    const b = moreBtn(); if (b) b.setAttribute('aria-expanded', String(moreOpen));
    if (moreOpen && G) updateMore(G.teams[G.me]);
  }
  function updateMore(team) {
    if (!moreOpen || !moreEl) return;
    const list = trayOrder(tabTypes(team, 'powers')), shown = new Set(list.length > TRAY_SLOTS ? list.slice(0, TRAY_SLOTS - 1) : list);
    const sig = list.join() + '|' + powerPins.join();
    if (sig !== moreSig) {
      moreSig = sig;
      // Each row: the power (icon, its name, which may wrap, and its state in a column of fixed width: one button that uses
      // it) and its pin (a button of its own). "In tray" says the power shows in the tray, pinned or not; the pin says
      // whether it is pinned.
      moreEl.innerHTML = '<p>All powers</p><ul role="list">' + list.map((type) => {
        const as = type.startsWith('as:'), d = as ? ASSAULT : POWERS[type.slice(3)], pin = powerPins.includes(type);
        return `<li class="pw-row"><button type="button" class="pw-use" data-type="${type}"><img alt="" src="${cameoURL(type, team.faction, team.variant)}"><span class="pw-nm">${d.name}${shown.has(type) ? '<small>In tray</small>' : ''}</span><span class="pw-st"></span></button>`
          + `<button type="button" class="pw-pin" data-pin="${type}" aria-pressed="${pin}" aria-label="${pin ? 'Unpin' : 'Pin'} ${d.name} ${pin ? 'from' : 'to'} tray" title="${pin ? 'Unpin from tray' : 'Pin to tray'}">${PIN_SVG}</button></li>`;
      }).join('') + '</ul>';
    }
    for (const row of moreEl.querySelectorAll('.pw-use')) {
      const type = row.dataset.type, lines = tipText(type) || [], ok = !!lines[4];
      const m = /^Charging (\d+)%/.exec(lines[3] || ''), st = ok ? 'READY' : m ? m[1] + '%' : '—';
      const el = row.querySelector('.pw-st'); if (el.textContent !== st) el.textContent = st;
      row.classList.toggle('ready', ok);
    }
    // above the tray, as wide as it, upward; scrolls when there is not room for the whole list
    const r = ui.powerRow.getBoundingClientRect(), top = Math.round(ui.topstrip.getBoundingClientRect().bottom) + 6;
    const w = Math.max(r.width, 248);   // (at least 248 px: on a narrow sidebar it reaches left over the battlefield, its right edge on the tray's)
    moreEl.style.left = Math.round(r.right - w) + 'px'; moreEl.style.width = Math.round(w) + 'px';
    moreEl.style.bottom = Math.round(window.innerHeight - r.top + 4) + 'px';
    moreEl.style.maxHeight = Math.max(60, Math.round(r.top - 4 - top)) + 'px';
  }
  // The tray: its slots (the usual power cards, so their charge, READY and clicks are the ones every card has), and MORE.
  function updateTray(team) {
    const list = trayOrder(tabTypes(team, 'powers')), over = list.length > TRAY_SLOTS, shown = over ? list.slice(0, TRAY_SLOTS - 1) : list, hidden = over ? list.slice(TRAY_SLOTS - 1) : [];
    const sig = shown.join() + (over ? '|more' : '') + '|' + powerPins.join();
    if (sig !== cameoSig.P) {
      cameoSig.P = sig; ui.powerRow.hidden = !list.length; rebuildStrip(team, 'P', shown, ui.powerRow, ''); tipHide();
      for (const b of ui.powerRow.querySelectorAll('.cameo')) {
        b.setAttribute('aria-label', b.title); b.removeAttribute('title');
        const pin = powerPins.includes(b.dataset.type);
        const nm = b.getAttribute('aria-label');
        b.insertAdjacentHTML('beforeend', `<span class="pw-pin" data-pin="${b.dataset.type}" role="button" aria-pressed="${pin}" aria-label="${pin ? 'Unpin' : 'Pin'} ${nm} ${pin ? 'from' : 'to'} tray" title="${pin ? 'Unpin from tray' : 'Pin to tray'}">${PIN_SVG}</span>`);
        b.classList.toggle('pinned', pin);
      }
      if (over) ui.powerRow.insertAdjacentHTML('beforeend', `<button type="button" class="pw-morebtn" data-more aria-haspopup="menu" aria-expanded="${moreOpen}" title="Every support power, and pins"><span>MORE</span><small></small><b></b></button>`);
      else if (moreOpen) openMore(false);
    }
    const mb = moreBtn();
    if (mb) {
      const n = hidden.filter((k) => powerIsReady(team, k)).length, badge = n ? `${n} ready` : '', more = `+${hidden.length}`;
      if (mb.querySelector('b').textContent !== badge) mb.querySelector('b').textContent = badge;
      if (mb.querySelector('small').textContent !== more) mb.querySelector('small').textContent = more;
      mb.classList.toggle('has-ready', !!n);
    }
    updateMore(team);
    if (tipFor) tipShow(tipFor);
  }
  if (TABS_ON) {
    ui.powerRow.addEventListener('pointerover', (e) => { const b = e.target.closest('.cameo'); if (b && e.pointerType !== 'touch') tipShow(b); });
    ui.powerRow.addEventListener('pointerleave', tipHide);
    ui.powerRow.addEventListener('pointerdown', tipHide);
    // clicks on a pin or on MORE come before the card's own (the strips' click handler checks trayClick first)
    window.addEventListener('pointerdown', (e) => { if (moreOpen && !e.target.closest('#powerMore, [data-more]')) openMore(false); }, true);
    window.addEventListener('resize', () => { if (moreOpen && G) updateMore(G.teams[G.me]); });
  }
  function trayClick(e) {
    if (!TABS_ON) return false;
    const pin = e.target.closest('#powerRow [data-pin]'); if (pin) { togglePin(pin.dataset.pin); return true; }
    if (e.target.closest('#powerRow [data-more]')) { openMore(!moreOpen); tipHide(); Sound.play('click'); return true; }
    return false;
  }
  if (TABS_ON) {
    document.body.classList.add('pc-tabs');
    ui.tabBar.hidden = false; ui.tabGrid.hidden = false;
    ui.tabBar.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; setTab(b.dataset.tab); Sound.play('click'); });
  }
  function rebuildStrip(team, side, types, el, empty) {
    const strip = el || (side === 'L' ? ui.stripL : ui.stripR);
    for (const b of strip.querySelectorAll('.cameo')) cameoEls.delete(b.dataset.type);
    strip.innerHTML = '';
    if (!types.length) {
      if (empty === '') return;
      const msg = document.createElement('p');
      msg.className = 'empty';
      msg.textContent = empty || (side === 'L' ? 'Construction Yard lost' : 'Build a Barracks or War Factory');
      strip.appendChild(msg);
      return;
    }
    for (const type of types) {
      if (type.startsWith('hd:')) { const h = document.createElement('div'); h.className = 'grp'; h.textContent = type.slice(3); strip.appendChild(h); continue; }   // (a heading: where the next ones are built)
      const as = type.startsWith('as:'), pw = type.startsWith('pw:') || as, wl = type.startsWith('wl:'), d = as ? ASSAULT : pw ? POWERS[type.slice(3)] : wl ? WALLS[type.slice(3)] : defOf(type);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'cameo'; btn.dataset.type = type;
      const nm = pw || wl ? d.name : nameOf(type, team.faction);   // (a faction's own name: the Rebels' Vehicle Works)
      btn.title = pw ? nm : `${nm}: $${d.cost}`;
      btn.innerHTML = `<img alt="" decoding="sync" src="${(el === ui.tabGrid ? pcPic : cameoURL)(type, team.faction, team.variant)}"><span class="nm">${nm}</span><span class="cost">${pw ? '' : '$' + d.cost}</span><span class="clock"></span><span class="st"></span><span class="ct"></span>`;
      strip.appendChild(btn);
      cameoEls.set(type, { btn, clock: btn.querySelector('.clock'), st: btn.querySelector('.st'), ct: btn.querySelector('.ct') });
    }
  }
  for (const b of document.querySelectorAll('.sb-arrows [data-scroll]')) {
    b.addEventListener('click', () => {
      const strip = TABS_ON ? ui.tabGrid : b.dataset.scroll === 'L' ? ui.stripL : ui.stripR, cam = strip.querySelector('.cameo');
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
      if (powerReady(team, key)) beginTarget(key); else if (!powerBase(team, key) && powerNeeds(key) === 'route') evaCalm('Needs a Tunnel Network', 4); else eva('Not available');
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
    else if (res === 'limit') evaCalm(UNIT_DEFS[type].signals ? `No more than ${UNIT_DEFS[type].max} Signals Operators for each Signals Bureau` : `No more than ${UNIT_DEFS[type].max} ${UNIT_DEFS[type].name}s at a time`, 4);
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
    if (trayClick(e)) { held = false; return; }
    const b = e.target.closest('.cameo');
    if (!b || held) { held = false; return; }
    cameoAction(b.dataset.type);
  });
  ui.strips.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.cameo');
    e.preventDefault();
    if (b) cameoCancel(b.dataset.type);
  });

  // Computers (review Round 2, section 14): the AUTO button is "Auto Dispatch", smaller and dim while off, its tooltip says
  // what it does and what stays on without it. The same switch and the same rules as the phones' AUTO (world.js setAuto).
  const PC_DISPATCH = !isTouch, AUTO_NAME = PC_DISPATCH ? 'Auto Dispatch' : 'Auto attack';
  if (PC_DISPATCH) {
    document.body.classList.add('pc-dispatch');
    ui.autoBtn.title = 'Auto Dispatch: sends your idle units against the enemy base, then new ground units in groups of 10 and aircraft as soon as they are ready. Off (the default): you decide when to attack; units still fire, answer fire and defend the base. Units you have ordered yourself, and units at a rally point you set, are never taken: select them and press RELEASE to hand them over.';
  }
  ui.autoBtn.addEventListener('click', () => {
    if (!G) return;
    const team = G.teams[G.me];
    if (!autoDispatchAllowed(team)) { evaCalm('Auto Dispatch is not allowed in this match', 4); return; }
    if (aimMove) { setAimMove(false); evaCalm('Attack move cancelled', 3); return; }   // waiting for the spot: a second press calls it off
    // On with one enemy side: a press turns it off. Otherwise a picker: Auto Attack (whom to attack, in a team game
    // with more than one enemy side) or a one-off Attack move.
    if (team.auto && G.teams.filter((t) => hostile(team.id, t.id)).length === 1) {
      setAuto(team, false); ui.autoBtn.setAttribute('aria-pressed', 'false'); eva(AUTO_NAME + ' off. New units guard the base'); return;
    }
    autoPicker(team);
  });
  // The Auto Attack picker (team games): each enemy side by colour and name, only those whose base this
  // side has found (scouted) can be picked; "Nearest" leaves the choice to the units, as before.
  const sideColour = (t) => FACTIONS[t.faction][t.variant === 3 ? 'alt3' : t.variant === 2 ? 'alt2' : t.variant ? 'alt' : 'pal'].main;
  const COLOUR_NAMES = { allies: ['blue', 'green', 'teal', 'rose'], soviets: ['red', 'amber', 'purple'], rebels: ['teal', 'ivory', 'slate'] };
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
        if (v === 'off') { setAuto(me, false); eva(AUTO_NAME + ' off. New units guard the base'); }
        else if (v === 'near') { setAuto(me, true, null); eva(AUTO_NAME + ' on'); }
        else if (v !== 'cancel') { const t = G.teams[+v]; setAuto(me, true, t.id); eva(`${AUTO_NAME} on: ${sideLabel(t)}`); }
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
      + `<p class="nw-sub">${one ? AUTO_NAME + ' keeps sending idle units; Attack move sends them all once.' : any ? 'Choose the enemy to attack.' : 'No enemy base located yet: scout first.'}</p><div class="ap-list">`
      + (one ? '' : foes.map(row).join(''))
      + `<button type="button" class="pf-btn ap-row${cur === 'near' ? ' on' : ''}" data-pick="near"${any ? '' : ' disabled'}><i class="ap-any"></i>${one ? AUTO_NAME : 'Nearest enemy'}${any ? '' : '<small>Not scouted</small>'}</button>`
      + '<button type="button" class="pf-btn ap-row" data-pick="amove"><i class="ap-move"></i>Attack move<small>Tap a spot, once</small></button>'
      + (team.auto ? `<button type="button" class="pf-btn ap-row" data-pick="off">${AUTO_NAME} off</button>` : '')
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
  // A building's research (UPGRADES in data.js, `at`). Round 13 (Taylor: the parchment card's colouring replaced): a panel in the HUD's
  // dark gunmetal, like General Rank and the build sidebar, with the faction's accent kept to edges and the main action. Head: the
  // building, what it is doing now, the credits, and Close (always in view). Under it a compact list (its own scroll) of this faction's
  // research here, each row an icon (genicons.js resIconURL), the name, cost and time and a state chip; beside it the selected entry's
  // detail: state, effect, the units it changes, each prerequisite ticked or missing, progress, and a fixed action area with Research
  // and Cancel (always in the same place, enabled or not). One research at a time in each building (team.labs, by building id); one
  // under way at another building of the type shows where (direction and distance from this one, Show to look there) and how far.
  // States (rsState): done, progress, held (paused: a prerequisite was lost), credits (waiting for credits), elsewhere, busy (this
  // building is researching something else), locked, available.
  let upEl = null, upSig = '', upAt = null, upB = null, upSel = null;
  const rsNarrow = () => innerWidth < 900 || innerHeight < 520;
  const rsIds = (me) => Object.keys(UPGRADES).filter((k) => UPGRADES[k].at === upAt && UPGRADES[k].factions.includes(me.faction) && researchOn(UPGRADES[k]));
  function rsState(me, k, r) {
    if (hasUpgrade(me, k)) return 'done';
    if (r && r.id === k) return r.held ? 'held' : r.stalled ? 'credits' : 'progress';
    if (labOf(me, k)) return 'elsewhere';
    if (researchBlock(me, k)) return 'locked';
    return r ? 'busy' : 'available';
  }
  // Each prerequisite and whether it is met: the research's building, its structures (req), an earlier research (needs).
  function rsNeeds(me, u) {
    const out = [[aName(u.at, me.faction), hasBuiltDone(me, u.at)]];
    for (const q of u.req || []) out.push([aName(q, me.faction), hasBuilt(me, q)]);
    if (u.needs) out.push([UPGRADES[u.needs].name, hasUpgrade(me, u.needs)]);
    return out;
  }
  // The other building researching `k`: it, its record, and where it is from this one.
  function rsWhere(me, k) {
    const L = labsOf(me), key = Object.keys(L).find((i) => L[i] && L[i].id === k), b = key && G.entities.find((e) => e.id === +key && e.alive);
    if (!b) return null;
    const dx = b.x - upB.x, dy = b.y - upB.y, d = Math.round(Math.hypot(dx, dy) / CELL);
    const dir = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
    return { b, r: L[key], text: d < 2 ? 'next to this one' : `${d} cells ${dir} of this one` };
  }
  const RS_CHIP = { done: 'COMPLETE', progress: 'RESEARCHING', held: 'PAUSED', credits: 'NO CREDITS', elsewhere: 'ELSEWHERE', busy: 'BUILDING BUSY', locked: 'LOCKED', available: 'AVAILABLE' };
  function upFill() {
    const me = G.teams[G.me], r = labIn(me, upB), ids = rsIds(me), narrow = rsNarrow(), bname = nameOf(upAt, me.faction);
    if (!upSel || !ids.includes(upSel)) upSel = (r && ids.includes(r.id) && r.id) || ids.find((k) => rsState(me, k, r) === 'available') || ids[0] || null;
    // Live values (credits, progress) are set in place after the markup (data-lt text, data-lw width), so the markup changes only
    // when a state does, and a tap is never lost to a rebuild under the finger.
    const pct = (x) => Math.floor(x * 100), live = {};
    const lt = (key, v) => { live[key] = v; return `<span data-lt="${key}"></span>`; };
    const lw = (key, x) => { live['w' + key] = (x * 100).toFixed(1) + '%'; return `<i data-lw="${key}"></i>`; };
    const row = (k) => {
      const u = UPGRADES[k], st = rsState(me, k, r), o = st === 'elsewhere' ? rsWhere(me, k) : null, prog = r && r.id === k ? r.progress : o ? o.r.progress : null;
      const chip = prog != null && st !== 'done' ? `${RS_CHIP[st]} ${lt('c' + k, pct(prog) + '%')}` : RS_CHIP[st];
      return `<button type="button" class="rs-row" data-sel="${k}" data-state="${st}"${upSel === k ? ' aria-pressed="true"' : ''}>`
        + `<img alt="" src="${resIconURL(k, me.faction)}"><span class="rs-nm">${u.name}</span><span class="rs-cost">$${u.cost} · ${u.time} s</span>`
        + `<span class="rs-chip">${chip}</span>${prog != null ? `<span class="rs-bar">${lw('b' + k, prog)}</span>` : ''}</button>`;
    };
    const list = ids.length ? ids.map(row).join('') : '<p class="rs-none">No research here for this side.</p>';
    let detail = '';
    if (upSel) {
      const k = upSel, u = UPGRADES[k], st = rsState(me, k, r), desc = typeof u.desc === 'string' ? u.desc : u.desc[me.faction];
      const o = st === 'elsewhere' ? rsWhere(me, k) : null, needs = rsNeeds(me, u), miss = needs.filter((n) => !n[1]).map((n) => n[0]);
      const here = r ? lt('s', pct(r.progress) + '%') : '';
      const status = { done: 'Complete: in effect for your side', progress: `Researching here · ${here}`,
        held: `Paused at ${here}: needs ${miss.join(', ') || 'a prerequisite'}`, credits: `Waiting for credits at ${here}: it goes on as credits come in`,
        elsewhere: o ? `Under way at your other ${bname}, ${o.text} · ${lt('s', pct(o.r.progress) + '%')}` : 'Under way at another building',
        busy: `This ${bname} is researching ${r ? UPGRADES[r.id].name : 'something else'}: one at a time in each building`,
        locked: researchBlock(me, k), available: 'Available' }[st];
      const elig = u.units ? u.units.map((t) => nameOf(t, me.faction)) : u.unlocks ? [nameOf(u.unlocks, me.faction)] : u.power ? [nameOf('rtruck', me.faction) + ' (one must be alive)'] : u.fx && u.fx.rearm ? ['armed aircraft'] : u.fx && u.fx.repair ? ['vehicles at the depot'] : null;
      const prog = st === 'progress' || st === 'held' || st === 'credits' ? r.progress : o ? o.r.progress : null;
      const canGo = st === 'available', canStop = st === 'progress' || st === 'held' || st === 'credits';
      // The primary action names the state when it cannot be pressed (round 14): Paused, Waiting for credits, Researching, Locked...
      const goTxt = { done: 'Complete ✓', progress: 'Researching…', held: 'Paused', credits: 'Waiting for credits', elsewhere: 'Under way elsewhere',
        busy: 'Building busy', locked: 'Locked' }[st] || `Research · $${u.cost}`;
      detail = `<div class="rs-dhead"><img alt="" src="${resIconURL(k, me.faction)}"><div><p class="rs-dname">${u.name}</p><p class="rs-dmeta">$${u.cost} credits · ${u.time} s</p></div></div>`
        + `<div class="rs-dtext"><p class="rs-status" data-state="${st}">${status}</p>`
        + (prog != null ? `<div class="rs-dbar">${lw('d', prog)}</div>` : '')
        + `<p class="rs-desc">${desc}</p>`
        + (elig ? `<p class="rs-line"><b>${u.unlocks ? 'Unlocks' : 'Affects'}</b> ${elig.join(', ')}</p>` : '')
        + `<p class="rs-line"><b>Requires</b> ${needs.map(([t, ok]) => `<span class="rs-req${ok ? ' ok' : ''}">${ok ? '✓' : '✗'} ${t}</span>`).join(' ')}</p></div>`
        + `<div class="rs-act">${o ? `<button type="button" class="gr-btn rs-show" data-show="${o.b.id}">Show that ${bname}</button>` : ''}<div class="gr-btns">`
        + `<button type="button" class="gr-btn go" data-up="${k}"${canGo ? '' : ' disabled'}>${goTxt}</button>`
        + `<button type="button" class="gr-btn" data-cancel="${k}"${canStop ? '' : ' disabled'}>Cancel</button></div></div>`;
    }
    const now = r ? `${r.held ? 'Paused' : r.stalled ? 'Waiting for credits' : 'Researching'}: ${UPGRADES[r.id].name} · ${lt('h', pct(r.progress) + '%')}` : 'Idle: ready to research';
    const html = `<div class="gr-head rs-head"><div class="rs-title"><b>${bname} research</b><small>${now}</small></div>`
      + `<div class="rs-cr"><b>${lt('cr', '$' + (ui.credits.textContent || Math.max(0, Math.floor(me.shown))))}</b><small>CREDITS</small></div>`
      + `<button type="button" class="gr-close" data-b="close" aria-label="Close">✕ <span>CLOSE</span></button></div>`
      + `<div class="rs-main"><div class="rs-list">${list}</div><div class="rs-detail" data-state="${upSel ? rsState(me, upSel, r) : ''}">${detail}</div></div>`;
    if (html !== upSig) {
      upSig = html;
      const card = upEl.querySelector('.gr-panel'), keep = card.querySelector('.rs-list'), top = keep ? keep.scrollTop : 0;
      card.dataset.faction = me.faction; card.classList.toggle('narrow', narrow);
      card.innerHTML = html;
      card.querySelector('.rs-list').scrollTop = top;
    }
    for (const e of upEl.querySelectorAll('[data-lt]')) { const v = String(live[e.dataset.lt]); if (e.textContent !== v) e.textContent = v; }
    for (const e of upEl.querySelectorAll('[data-lw]')) { const v = live['w' + e.dataset.lw]; if (e.style.width !== v) e.style.width = v; }
  }
  // Is there research for this side at a building of this type?
  const hasLab = (team, type) => Object.values(UPGRADES).some((u) => u.at === type && u.factions.includes(team.faction) && researchOn(u));
  // bld: the building whose research panel this is (a building type alone, from older callers: its oldest finished building).
  function openUpgrades(bld) {
    if (!G || G.over) return;
    if (typeof bld === 'string') bld = buildingsOf(G.me).filter((b) => b.type === bld && b.buildT >= 1).sort((a, b) => a.id - b.id)[0];
    if (!bld) return;
    if (upB !== bld) upSel = null;
    upB = bld; upAt = bld.type;
    if (!upEl) {
      upEl = document.createElement('div'); upEl.id = 'upgrades';
      upEl.innerHTML = '<div class="gr-panel rs-panel" role="dialog" aria-label="Research"></div>';
      upEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (ev.target === upEl) { upEl.hidden = true; return; }   // a tap outside the panel
        if (!b) return;
        const me = G && G.teams[G.me];
        if (b.dataset.sel) { upSel = b.dataset.sel; Sound.play('click'); upFill(); return; }
        if (b.dataset.up && me && !G.over) {
          const err = startResearch(me, b.dataset.up, upB);
          if (err === 'busy') evaCalm('Already researching here', 3); else if (err === 'busy-same') evaCalm('Researching', 3); else if (err) evaCalm('Not available', 3); else eva('Building');
          upFill(); return;
        }
        if (b.dataset.cancel && me) { cancelResearch(me, b.dataset.cancel); eva('Cancelled'); upFill(); return; }
        if (b.dataset.show) { const e = G.entities.find((x) => x.id === +b.dataset.show); if (e) centerOn(e.x, e.y); upEl.hidden = true; return; }
        if (b.dataset.b === 'close') upEl.hidden = true;
      });
      addEventListener('resize', () => { if (upEl && !upEl.hidden) { upSig = ''; upFill(); } });
      document.body.append(upEl);
    }
    upSig = '';
    upFill();
    upEl.hidden = false;
  }
  window.openResearch = openUpgrades;
  // The Tunnel Network panel (Rebels, 2026-12-12): one tunnel selected, TUNNEL n/cap. The whole network's units underground, each with
  // its picture, rank, health, places and state (on its way through, ready, coming out here or at another tunnel), DEPLOY HERE / HOLD per
  // unit, EVACUATE ALL HERE, the network's places used, this tunnel's health and an obstructed exit. Orders: world.js commandTunnelOut and
  // commandTunnelHold (netcore COMMANDS: a guest's go to the host). On a guest the list is the host's routeView (team.route).
  let tnEl = null, tnB = null, tnSig = '';
  function tnFill() {
    const me = G.teams[G.me], R = routeOf(me), b = tnB, cap = R.view ? R.cap : tunnelCap(me), used = tunnelUsed(me), blk = R.blk && R.blk[b.id];
    const hp = b.hp / b.maxHp, stars = (r) => (r >= VET.at.length ? '★' : '▲'.repeat(r || 0));
    const rows = R.net.slice().sort((a, c) => (a.go === b.id) - (c.go === b.id) || a.n - c.n).map((r) => {
      const d = UNIT_DEFS[r.type], f = Math.max(0, Math.min(1, r.hp / (r.mh || d.hp))), wait = Math.ceil(r.at - G.t);
      const st = r.go === b.id ? (wait > 0 ? `OUT HERE IN ${wait} S` : blk ? 'EXIT BLOCKED' : 'COMING OUT') : r.go ? 'OUT AT ANOTHER TUNNEL' : wait > 0 ? `IN TRANSIT ${wait} S` : 'READY';
      const state = r.go === b.id ? (blk ? 'blocked' : 'progress') : r.go ? 'elsewhere' : wait > 0 ? 'credits' : 'available';
      const btn = r.go === b.id ? `<button type="button" class="gr-btn tn-b" data-hold="${r.n}">HOLD</button>` : `<button type="button" class="gr-btn go tn-b" data-out="${r.n}">DEPLOY HERE</button>`;
      return `<div class="rs-row tn-row" data-state="${state}"><img alt="" src="${cameoURL(r.type, me.faction)}"><span class="rs-nm">${d.name}${r.rank ? ` <i class="tn-rk">${stars(r.rank)}</i>` : ''}</span>`
        + `<span class="rs-cost">${r.free ? 'reinforcement' : `${r.slots} place${r.slots === 1 ? '' : 's'}`} · ${st}</span><span class="tn-act">${btn}</span>`
        + `<span class="tn-hp"><i style="width:${(f * 100).toFixed(0)}%" data-s="${f > 0.5 ? 'ok' : f > 0.25 ? 'warn' : 'low'}"></i></span></div>`;
    }).join('');
    const html = `<div class="gr-head rs-head"><div class="rs-title"><b>Tunnel Network</b><small>${R.net.length} unit${R.net.length === 1 ? '' : 's'} underground · this tunnel ${Math.ceil(hp * 100)}% health${blk ? ' · <em class="tn-blk">EXIT OBSTRUCTED</em>' : ''}</small></div>`
      + `<div class="rs-cr tn-cap"><b>${used}/${cap}</b><small>PLACES</small></div>`
      + `<button type="button" class="gr-close" data-b="close" aria-label="Close">✕ <span>CLOSE</span></button></div>`
      + `<div class="tn-bar"><i style="width:${Math.min(100, (used / cap) * 100).toFixed(1)}%"></i></div>`
      + `<div class="rs-list tn-list">${rows || '<p class="rs-none">Nobody underground. Select infantry or vehicles and click a tunnel to send them in; they can come out of any of your tunnels.</p>'}</div>`
      + `<div class="tn-foot"><span>Infantry 1 place · vehicles 2 · Scrapjaws and Sandstorms 3. Units underground are lost if your last tunnel falls.</span>`
      + `<button type="button" class="gr-btn go" data-all="1"${R.net.some((r) => r.go !== b.id) ? '' : ' disabled'}>EVACUATE ALL HERE</button></div>`;
    if (html === tnSig) return;
    tnSig = html;
    const card = tnEl.querySelector('.gr-panel'), keep = card.querySelector('.rs-list'), top = keep ? keep.scrollTop : 0;
    card.dataset.faction = me.faction; card.innerHTML = html;
    card.querySelector('.rs-list').scrollTop = top;
  }
  function openTunnel(b) {
    if (!G || G.over || !b) return;
    tnB = b;
    if (!tnEl) {
      tnEl = document.createElement('div'); tnEl.id = 'tunnel';
      tnEl.innerHTML = '<div class="gr-panel rs-panel tn-panel" role="dialog" aria-label="Tunnel Network"></div>';
      tnEl.addEventListener('click', (ev) => {
        const t = ev.target.closest('button'), me = G && G.teams[G.me];
        if (ev.target === tnEl) { tnEl.hidden = true; return; }
        if (!t || !me || !tnB) return;
        if (t.dataset.out) { commandTunnelOut(me, tnB.id, [+t.dataset.out]); Sound.ack('inf'); }
        else if (t.dataset.hold) { commandTunnelHold(me, tnB.id, [+t.dataset.hold]); Sound.play('click'); }
        else if (t.dataset.all) { commandTunnelOut(me, tnB.id, 'all'); eva('Evacuating'); Sound.ack('inf'); }
        else if (t.dataset.b === 'close') { tnEl.hidden = true; return; }
        tnSig = ''; tnFill();
      });
      document.body.append(tnEl);
    }
    tnSig = ''; tnFill();
    tnEl.hidden = false;
  }
  window.openTunnel = openTunnel;
  // General Rank (rank.js), round 3 (Taylor: the parchment dialog replaced): a panel in the HUD's own dark metal, with the build sidebar's
  // type and the faction's accent. Top: the rank (stars), an XP bar to the next rank, the unspent points, Close. Then the choices as
  // tiles in three groups (1★, 3★, 5★): side by side on a wide screen; on a narrow one (a phone) three rank tabs and one group at a time.
  // A tile: its icon (genicons.js), name, and cost or tier (I / II / III pips), in one of four looks: available, no point to spend,
  // locked (by rank) and owned (all bought). A tap selects it; its description and its Unlock action are in a fixed detail area under (on
  // a phone: beside) the tiles, where the confirm step ("This is final") also appears, so nothing moves the grid. Locked ranks can be
  // looked at. It opens on the highest unlocked group that has a choice you can buy now (else the highest unlocked).
  let genEl = null, genSig = '', genAsk = null, genSel = null, genTab = null;
  const ROMAN = ['I', 'II', 'III'];
  const genNarrow = () => innerWidth < 900 || innerHeight < 520;
  function genState(me, n) {
    const g = genOf(me), t = g.spent[n.id] || 0, max = n.tiers || 1;
    if (t >= max) return 'owned';
    if (g.rank < n.rank) return 'locked';
    if (g.pts < 1) return 'nopoint';
    return 'available';
  }
  function genDefaultTab(me) {
    const g = genOf(me), tree = genTree(me);
    for (const rk of [5, 4, 3, 2, 1]) if (g.rank >= rk && tree.some((n) => n.rank === rk && genState(me, n) === 'available')) return rk;
    return Math.max(1, Math.min(5, g.rank));
  }
  function genFill() {
    const me = G.teams[G.me], g = genOf(me), tree = genTree(me), narrow = genNarrow();
    if (!genTab) genTab = genDefaultTab(me);
    if (!genSel || !genNode(me, genSel)) genSel = (tree.find((n) => n.rank === genTab && genState(me, n) === 'available') || tree.find((n) => n.rank === genTab) || tree[0]).id;
    const prev = g.rank > 1 ? GEN.xp[g.rank - 2] : 0, next = g.rank < 5 ? GEN.xp[g.rank - 1] : null;
    const pct = next ? Math.max(0, Math.min(1, (g.xp - prev) / (next - prev))) : 1;
    const stars = [1, 2, 3, 4, 5].map((i) => `<i class="${i <= g.rank ? 'on' : ''}">★</i>`).join('');
    const head = `<div class="gr-rank"><span class="gr-stars" aria-label="General rank ${g.rank}">${stars}</span><b>RANK ${g.rank}</b></div>`
      + `<div class="gr-xp"><div class="gr-xpbar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div><small>${next ? `${Math.floor(g.xp)} / ${next} XP` : `${Math.floor(g.xp)} XP · highest rank`}</small></div>`
      + `<div class="gr-pts${g.pts ? ' has' : ''}"><b>${g.pts}</b><small>POINT${g.pts === 1 ? '' : 'S'}</small></div>`;
    const pips = (n, t) => (n.tiers ? `<span class="gr-pips">${ROMAN.slice(0, n.tiers + (n.base || 0)).map((r, i) => `<i class="${i < t + (n.base || 0) ? 'on' : ''}${i < (n.base || 0) ? ' free' : ''}">${r}</i>`).join('')}</span>` : '');
    const tile = (n) => {
      const st = genState(me, n), t = g.spent[n.id] || 0;
      const cost = st === 'owned' ? (n.tiers ? 'ALL TIERS' : 'OWNED') : st === 'locked' ? `RANK ${['I', 'II', 'III', 'IV', 'V'][n.rank - 1]}` : n.tiers ? `TIER ${genTierName(n, t + 1)} · 1 PT` : '1 POINT';
      return `<button type="button" class="gr-tile" data-node="${n.id}" data-state="${st}"${genSel === n.id ? ' aria-pressed="true"' : ''}>`
        + `<img alt="" src="${genIconURL(n.id, me.faction)}"><span class="gr-nm">${n.name}</span>${pips(n, t)}<span class="gr-cost">${cost}</span></button>`;
    };
    // (2026-12-12 overhaul: a band for each of the five ranks, its insignia plate on the left, its choices across; the dossier of the
    // selected choice on the right. Narrow screens: a tab for each rank, as before.)
    const TITLE = { 1: 'Field Command', 2: 'Tactics', 3: 'Operations', 4: 'Doctrine', 5: 'Strategic Command' }, RN = ['I', 'II', 'III', 'IV', 'V'];
    const groups = [1, 2, 3, 4, 5].map((rk) => {
      const lock = g.rank < rk, own = tree.filter((n) => n.rank === rk && genState(me, n) === 'owned').length;
      return `<section class="gr-group gr-band${lock ? ' locked' : ''}${g.rank === rk ? ' now' : ''}${narrow && genTab !== rk ? ' off' : ''}" data-rank="${rk}">`
        + `<div class="gr-ins"><span class="gr-istars">${'★'.repeat(rk)}</span><b>RANK ${RN[rk - 1]}</b><small>${TITLE[rk]}</small>${lock ? `<i class="gr-ilock">LOCKED</i>` : own ? `<i class="gr-iown">${own} TAKEN</i>` : ''}</div>`
        + `<div class="gr-tiles">${tree.filter((n) => n.rank === rk).map(tile).join('')}</div></section>`;
    }).join('');
    const tabs = narrow ? `<div class="gr-tabs" role="tablist">${[1, 2, 3, 4, 5].map((rk) => {
      const lock = g.rank < rk, can = tree.filter((n) => n.rank === rk && genState(me, n) === 'available').length;
      return `<button type="button" role="tab" data-tab="${rk}" aria-selected="${genTab === rk}" class="${lock ? 'locked' : ''}">${RN[rk - 1]}${lock ? ' <i class="gr-lock">🔒︎</i>' : can ? ` <i class="gr-dot">${can}</i>` : ''}</button>`;
    }).join('')}</div>` : '';
    // The detail area: the selected choice, its action and the confirm step (fixed size: it never moves the tiles).
    const n = genNode(me, genSel), st = genState(me, n), t = g.spent[n.id] || 0, why = genBlock(me, n.id);
    const what = n.tiers ? `Tier ${genTierName(n, Math.min(t + 1, n.tiers))}` : 'Unlock';
    const status = st === 'owned' ? (n.tiers ? 'All tiers owned' : 'Owned') : st === 'locked' ? `Needs General rank ${n.rank}` : st === 'nopoint' ? 'No point to spend yet: earn XP to rank up' : n.tiers && (t || n.base) ? `Tier ${genTierName(n, t) || 'I'} owned${!t ? ' (free with the Airfield)' : ''}` : 'Available';
    const act = genAsk === n.id && !why
      ? `<p class="gr-ask">Spend 1 point on ${n.name}${n.tiers ? ' ' + genTierName(n, t + 1) : ''}? This is final.</p><div class="gr-btns"><button type="button" class="gr-btn go" data-yes="${n.id}">Confirm</button><button type="button" class="gr-btn" data-no="1">Back</button></div>`
      : `<div class="gr-btns"><button type="button" class="gr-btn go" data-gen="${n.id}"${why ? ' disabled' : ''}>${st === 'owned' ? (n.tiers ? 'All tiers owned' : 'Owned') : `${what} · 1 point`}</button></div>`;
    const kind = n.power ? 'Command power' : n.unit ? 'New unit' : n.vet ? 'Training' : n.fx || n.observers || n.salvage ? 'Doctrine' : 'Doctrine';
    const detail = `<img alt="" src="${genIconURL(n.id, me.faction)}"><div class="gr-dtext"><p class="gr-dname">${n.name} ${pips(n, t)}</p><p class="gr-dmeta">Rank ${['I', 'II', 'III', 'IV', 'V'][n.rank - 1]} · ${kind} · <span data-state="${st}">${status}</span></p>`
      + `<p class="gr-ddesc">${n.desc}${n.power === 'para' && hasPower(me, 'para') ? ` <b class="gr-now">Your drop now: ${paraDropText(me)}.</b>` : ''}</p></div><div class="gr-act">${act}</div>`;
    const foot = `XP: 1 for every $100 of enemy units and structures destroyed. Command-power kills: ${g.pk} (no XP).${g.sg ? ` Salvage: $${Math.round(g.sp)} paid of $${Math.round(g.sg)}.` : ''}`;
    const html = `<div class="gr-head">${head}<button type="button" class="gr-close" data-b="close" aria-label="Close">✕ <span>CLOSE</span></button></div>`
      + `<div class="gr-main">${tabs}<div class="gr-groups">${groups}</div><div class="gr-detail" data-state="${st}">${detail}</div></div><p class="gr-foot">${foot}</p>`;
    if (html !== genSig) {
      genSig = html;
      const card = genEl.querySelector('.gr-panel');
      card.dataset.faction = me.faction; card.classList.toggle('narrow', narrow); card.classList.add('cmd');
      card.innerHTML = html;
    }
  }
  function openGeneral() {
    if (!G || G.over || !genActive(G.teams[G.me])) return;
    if (!genEl) {
      genEl = document.createElement('div'); genEl.id = 'general';
      genEl.innerHTML = '<div class="gr-panel" role="dialog" aria-label="General Rank"></div>';
      genEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (ev.target === genEl) { genAsk = null; genEl.hidden = true; return; }   // a tap outside the panel
        if (!b) return;
        const me = G && G.teams[G.me];
        if (b.dataset.tab) { genTab = +b.dataset.tab; genAsk = null; const f = genTree(me).find((n) => n.rank === genTab && genState(me, n) === 'available') || genTree(me).find((n) => n.rank === genTab); genSel = f && f.id; Sound.play('click'); genFill(); return; }
        if (b.dataset.node) { genSel = b.dataset.node; genAsk = null; Sound.play('click'); genFill(); return; }
        if (b.dataset.gen) { genAsk = b.dataset.gen; Sound.play('click'); genFill(); return; }
        if (b.dataset.no) { genAsk = null; genFill(); return; }
        if (b.dataset.yes && me && !G.over) {
          const err = spendPoint(me, b.dataset.yes);
          genAsk = null;
          if (err && !G.remote) evaCalm(err, 3); else eva('Upgrade complete');
          genFill(); return;
        }
        if (b.dataset.b === 'close') { genAsk = null; genEl.hidden = true; }
      });
      addEventListener('resize', () => { if (genEl && !genEl.hidden) { genSig = ''; genFill(); } });
      document.body.append(genEl);
    }
    genSig = ''; genAsk = null; genSel = null; genTab = null;
    genFill();
    genEl.hidden = false;
  }
  window.openGeneral = openGeneral;
  ui.genBtn.addEventListener('click', () => { if (genEl && !genEl.hidden) genEl.hidden = true; else openGeneral(); });
  let genBtnSig = '';
  function genHud(team) {
    const on = genActive(team) && !G.spectate;
    if (ui.genBtn.hidden === on) ui.genBtn.hidden = !on;
    if (!on) return;
    const g = genOf(team), next = g.rank < 5 ? GEN.xp[g.rank - 1] : null;
    const sig = g.rank + '|' + Math.floor(g.xp) + '|' + g.pts;
    if (sig === genBtnSig) return;
    genBtnSig = sig;
    ui.genBtn.querySelector('.gen-stars').textContent = '★'.repeat(g.rank) + '☆'.repeat(5 - g.rank);
    ui.genBtn.querySelector('.gen-xp').textContent = next ? `${Math.floor(g.xp)}/${next}` : 'MAX';
    ui.genBtn.querySelector('.gen-pts').textContent = g.pts ? String(g.pts) : '';
    ui.genBtn.title = `General rank ${g.rank}: ${g.pts} point${g.pts === 1 ? '' : 's'} to spend`;
    if (HUD2) {
      const prev = g.rank > 1 ? GEN.xp[g.rank - 2] : 0, f = next ? Math.max(0, Math.min(1, (g.xp - prev) / (next - prev))) : 1;
      ui.genBtn.style.setProperty('--xp', f.toFixed(3));
      ui.genBtn.querySelector('.gen-stars').innerHTML = '★'.repeat(g.rank) + `<s>${'★'.repeat(5 - g.rank)}</s>`;
      ui.genBtn.querySelector('.gen-rk').textContent = `RANK ${g.rank}` + (next ? ` · ${Math.floor(g.xp)}/${next} XP` : ' · TOP RANK');
      if (g.pts) ui.genBtn.querySelector('.gen-pts').textContent = `${g.pts} PT${g.pts === 1 ? '' : 'S'}`;
      ui.genBtn.classList.toggle('has-pts', !!g.pts);
    }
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
  const hudCost = { n: 0, ms: 0, max: 0 };
  function updateSidebar(dt) {
    hudT -= dt;
    if (hudT > 0 || !G) return;
    hudT = 0.1;
    const team = G.teams[G.me];
    const shown = Math.max(0, Math.floor(team.shown));
    ui.credits.textContent = String(shown);
    // The research panel's credits: the HUD's own figure, written in the same tick (it showed the unrolled total before, round 14).
    if (upEl && !upEl.hidden) { const c = upEl.querySelector('[data-lt="cr"]'); if (c && c.textContent !== '$' + shown) c.textContent = '$' + shown; }
    const clock = battleClock(G.t);
    if (ui.clock.textContent !== clock) ui.clock.textContent = clock;
    // Tick while the counter rolls, like the classic sidebar.
    if (lastCredits !== null && shown !== lastCredits && !G.paused && !(Replay.playing && Replay.paused)) Sound.play(shown > lastCredits ? 'cashUp' : 'cashDown');
    lastCredits = shown;
    // (computers: named Auto Dispatch, and quieter while it is off; phones keep AUTO as it was)
    const autoLabel = PC_DISPATCH ? (!autoDispatchAllowed(team) ? 'DISPATCH: NOT IN THIS MATCH' : team.auto ? `AUTO DISPATCH: ON ${Math.min(team.waiting || 0, GROUP_SIZE)}/${GROUP_SIZE}` : 'AUTO DISPATCH: OFF')
      : team.auto ? `AUTO ${Math.min(team.waiting || 0, GROUP_SIZE)}/${GROUP_SIZE}` : 'AUTO OFF';
    if (ui.autoLabel.textContent !== autoLabel) ui.autoLabel.textContent = autoLabel;
    if (giveEl && !giveEl.hidden && (G.over || team.out)) giveEl.hidden = true;
    if (upEl && !upEl.hidden) { if (G.over || team.out || !upB || !upB.alive || upB.team !== G.me) upEl.hidden = true; else upFill(); }
    if (tnEl && !tnEl.hidden) { if (G.over || team.out || !tnB || !tnB.alive || tnB.team !== G.me) tnEl.hidden = true; else tnFill(); }
    genHud(team);
    if (HUD2) hud2Tick();
    if (genEl && !genEl.hidden) { if (G.over || team.out) genEl.hidden = true; else genFill(); }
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
    const pwOff = noPower(team) ? 'hidden' : '';   // (the Rebels: no power bar; its place in the sidebar kept, so the layout holds)
    if (ui.powerBar.style.visibility !== pwOff) ui.powerBar.style.visibility = pwOff;

    if (TABS_ON) updateTabs(team);
    else for (const side of ['L', 'R']) {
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
        if (!powerBase(team, key)) { p = 0; st = powerNeeds(key) === 'route' ? 'NEEDS TUNNEL' : 'NEEDS BASE'; dim = true; }   // (a tunnel power with no Tunnel Network: shown, not charging)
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
        const held = count && list.some((i) => i.type === type && opHeld(team, i));   // (Operators over the Bureau cap wait: round 24)
        if (cur && cur.type === type && !held) { p = cur.progress; st = cur.stalled ? 'ON HOLD' : ''; }
        else if (held) { const h = list.find((i) => i.type === type); p = h.progress; st = 'ON HOLD'; }
        else if (count) st = available(team, type) ? 'QUEUED' : 'ON HOLD';   // (its producer is lost)
        else if (list.length && !TABS_ON) dim = true;
        // (the tabbed sidebar: another unit in the queue is no reason to dim; only what cannot be ordered now is, with why)
        if (TABS_ON && !st) { const why = list.length >= QUEUE_MAX ? 'QUEUE FULL' : unitCount(team, type) >= unitMax(team, type) ? 'MAX' : padRoom(team, UNIT_DEFS[type].producer) <= 0 ? 'PADS FULL' : ''; if (why) { st = why; dim = true; } }
      }
      el.clock.style.setProperty('--p', p);
      el.clock.hidden = !(p > 0 && p < 1);
      if (el.st.textContent !== st) el.st.textContent = st;
      el.btn.classList.toggle('ready', st === 'READY');
      el.btn.classList.toggle('hold', st === 'ON HOLD');
      el.btn.classList.toggle('dim', dim);
      el.btn.classList.toggle('busy', p > 0 && p < 1);
      el.btn.classList.toggle('queued', st === 'QUEUED');
      const ct = count > 1 ? String(count) : '';
      if (el.ct.textContent !== ct) el.ct.textContent = ct;
    }
    // A structure ready to place opens a folded console, once (it can be folded again while it waits).
    if (buildReady && !buildReadyWas && document.body.classList.contains('fold')) setFold(false);
    buildReadyWas = buildReady;
    updateSelbar();
    updateSquads();
    updateFixBar();
  }

  // Context buttons for the current selection.
  let selSig = '', sellArmed = null, selOn = false;
  // The buttons the selection offers: [act, label] (updateSelbar draws them; the order keys check them).
  const STANCE_UI = !isTouch;   // (phones: no stance control yet, owner's brief: no mobile redesign in this phase)
  const STANCE_NAME = { guard: 'Guard', aggressive: 'Aggressive', hold: 'Hold position', holdfire: 'Hold fire' };
  const STANCE_ORDER = ['guard', 'aggressive', 'hold', 'holdfire'];
  const STANCE_TIP = 'Stance (V): Guard fights what comes near and keeps to its spot; Aggressive follows further, never across the map; '
    + 'Hold position fires at what comes into range and never moves to engage; Hold fire shoots only when ordered (ambushes). '
    + 'Hold position and Hold fire units are never sent off by Auto Dispatch or base defence.';
  const SEL_TIP = { stance: STANCE_TIP,
    release: 'Release to Auto Dispatch (R): hand the selected units back to automatic army management. With Auto Dispatch off they go and wait at the base; with it on, these units head out now. Units on Hold Position or Hold Fire keep their stance and stay put.',
    norally: 'Remove this rally point: new units from this building go back to automatic management (they wait round the base, and Auto Dispatch may send them).',
    rally: 'Set a rally point: new units from this building gather there and stay yours to command (Auto Dispatch never takes them).' };
  function selButtons() {
    const sel = G.selection.filter((e) => e.alive);
    const one = sel.length === 1 ? sel[0] : null;
    const own = sel.filter((e) => e.team === G.me);
    const fighters = own.filter((e) => e.kind === 'unit' && !e.def.harvester && !e.def.lift && (e.def.weapon || e.def.wing || e.cls === 'air'));
    const bld = one && one.kind === 'bld' && one.team === G.me ? one : null;
    const btns = [];
    if (!sel.length) return btns;
    if (own.some((e) => e.kind === 'unit' && e.def.deploys)) btns.push(['deploy', 'DEPLOY']);
    else if (own.some((e) => e.kind === 'unit' && e.def.command)) btns.push(['deploy', own.some((e) => e.def.command && (e.depWant || e.setup > 0)) ? 'PACK UP' : 'DEPLOY']);   // (Command Carrier)
    if (fighters.length) btns.push(['hunt', 'ATTACK'], ['guard', 'GUARD']);
    if (fighters.length) btns.push(['span', 'ATTACK GROUND']);
    // Stance (computers; world.js setStance): how the selected ground units fight on their own. One button cycles it.
    const stancers = STANCE_UI ? fighters.filter((e) => e.cls !== 'air') : [];
    if (stancers.length) { const ss = new Set(stancers.map(stanceOf)); btns.push(['stance', 'STANCE: ' + (ss.size > 1 ? 'MIXED' : STANCE_NAME[[...ss][0]].toUpperCase())]); }
    if (own.some((e) => e.kind === 'unit')) btns.push(['stop', 'STOP']);
    // Release to Auto Dispatch (computers; world.js commandRelease): only while something selected is the player's to release.
    if (STANCE_UI && own.some(releasable)) btns.push(['release', 'RELEASE']);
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
      if (bld.def.route && bld.buildT >= 1) { const T = G.teams[G.me]; btns.push(['tunnel', `TUNNEL ${tunnelUsed(T)}/${tunnelCap(T)}`]); }
      if (bld.buildT >= 1 && hasLab(G.teams[G.me], bld.type)) { const r = labIn(G.teams[G.me], bld); btns.push(['upgrades', r ? `RESEARCH ${Math.floor(r.progress * 100)}%` : 'RESEARCH']); }
      if (!FIX_UI) {   // (computers, PC test build: REPAIR and SELL are the buttons under the radar)
        btns.push(['repair', bld.repairing ? 'REPAIRING' : 'REPAIR']);
        if (bld.type !== 'cy') btns.push(['sell', sellArmed === bld ? 'CONFIRM' : 'SELL']);
      }
    }
    btns.push(['close', '✕']);
    return btns;
  }
  function updateSelbar() {
    if (HUD2) { if (!ui.selbar.hidden) ui.selbar.hidden = true; updateCmdStrip(); return; }
    const sel = G.selection.filter((e) => e.alive);
    // body.sel-on: portrait touch screens show the panel in the console, in place of the squad row (style.css).
    if (!sel.length) { ui.selbar.hidden = true; selSig = ''; if (selOn) { selOn = false; document.body.classList.remove('sel-on'); } return; }
    ui.selbar.hidden = false;
    if (!selOn) { selOn = true; document.body.classList.add('sel-on'); selMore(); }
    const one = sel.length === 1 ? sel[0] : null;
    ui.selName.textContent = one ? ((lastSeen(one) ? 'LAST SEEN · ' : '') + (one.kind === 'bld' ? nameOf(one.type, one.faction) : one.def.name) + (one.def.wing ? ` · ${one.deck}/${one.def.wing.n} jets ready` + (one.spare === undefined ? '' : `, ${one.spare} spare`) : '') + (one.def.carry ? ` · ${(one.cargo || []).length}/${one.def.carry} aboard` : '') + (one.def.crew && alliedSides(one.team, G.me) ? ' · ' + crewLine(one) : '') + (one.rank ? ' · ' + VET.names[one.rank] : '') + (hostile(one.team, G.me) ? ' · enemy' : one.team !== G.me ? ' · ally' : '')) : `${sel.length} units`;
    const hp = one ? one.hp / one.maxHp : sel.reduce((s, e) => s + e.hp / e.maxHp, 0) / sel.length;
    ui.selHp.style.setProperty('--p', Math.max(0, hp));
    ui.selHp.dataset.state = hp > 0.5 ? 'ok' : hp > 0.25 ? 'warn' : 'low';
    const bld = one && one.kind === 'bld' && one.team === G.me ? one : null;
    const btns = selButtons();
    const armed = { span: !!aimSpan, dropat: !!aimDrop };
    const sig = btns.map((b) => b.join(':') + (armed[b[0]] ? '*' : '')).join('|');
    if (sig !== selSig) {
      selSig = sig;
      const ico = (a) => (!isTouch && BTN_ICON[a] ? ` class="cmd-ico-${BTN_ICON[a]}${armed[a] ? ' cmd-armed' : ''}"` : '');
      ui.selBtns.innerHTML = btns.map(([a, l]) => `<button type="button" data-act="${a}"${SEL_TIP[a] ? ` title="${SEL_TIP[a]}"` : ''}${ico(a)}${(a === 'repair' && bld && bld.repairing) || armed[a] ? ' aria-pressed="true"' : ''}>${l}</button>`).join('');
    }
    selMore();
  }
  // Computers, PC test build: one structure selected, its panel stands just above it on the screen (just below when there
  // is no room above), follows it as the view pans and zooms, stays on the battlefield clear of the top strip and the
  // sidebar, and is hidden while the structure is off the battlefield. Units' panel: where it was (style.css).
  let anchored = false;
  function placeSelbar() {
    const sb = ui.selbar, sel = G && !sb.hidden ? G.selection.filter((e) => e.alive) : [];
    const b = sel.length === 1 && sel[0].kind === 'bld' ? sel[0] : null;
    if (!b) { if (anchored) { anchored = false; sb.classList.remove('anchored'); sb.style.left = sb.style.top = sb.style.visibility = ''; } return; }
    if (!anchored) { anchored = true; sb.classList.add('anchored'); }
    const r = canvas.getBoundingClientRect(), f = fieldRect(), side = $('sidebar').getBoundingClientRect();
    let y1 = f.y1;
    if (side.height && side.top > r.top + r.height / 2) y1 = Math.min(y1, side.top - r.top);   // (a console along the bottom: portrait windows)
    const [a0, b0, a1, b1] = bldBox(b), sx0 = (a0 - cam.x) * cam.z, sy0 = (b0 - cam.y) * cam.z, sx1 = (a1 - cam.x) * cam.z, sy1 = (b1 - cam.y) * cam.z;
    if (sx1 < f.x0 || sx0 > f.x1 || sy1 < f.y0 || sy0 > y1) { sb.style.visibility = 'hidden'; return; }
    const W = sb.offsetWidth, H = sb.offsetHeight, M = 6;
    let x = (sx0 + sx1) / 2 - W / 2, y = sy0 - H - M;
    if (y < f.y0 + M) y = sy1 + M;   // no room above: just below
    x = Math.max(f.x0 + M, Math.min(f.x1 - W - M, x));
    y = Math.max(f.y0 + M, Math.min(y1 - H - M, y));
    sb.style.left = Math.round(r.left + x) + 'px'; sb.style.top = Math.round(r.top + y) + 'px'; sb.style.visibility = '';
  }
  // REPAIR and SELL by the radar: shown in a battle you command (not watching or a replay); a press turns its mode on, a
  // second press off.
  let fixShown = null;
  function updateFixBar() {
    const on = !!(FIX_UI && G && !G.over && !G.spectate && !(typeof Replay === 'object' && Replay.playing));
    if (!on && fixMode) setFix(null);
    if (on === fixShown) return;
    fixShown = on; ui.fixBar.hidden = !on; document.body.classList.toggle('pc-fix', on);
  }
  if (FIX_UI) {
    ui.repairBtn.addEventListener('click', () => { if (G) setFix(fixMode === 'repair' ? null : 'repair'); Sound.play('click'); });
    ui.sellBtn.addEventListener('click', () => { if (G) setFix(fixMode === 'sell' ? null : 'sell'); Sound.play('click'); });
  }
  // The fade on the selection buttons' right edge (touch screens), while some are scrolled out of sight.
  function selMore() { const b = ui.selBtns; b.classList.toggle('more', b.scrollLeft + b.clientWidth < b.scrollWidth - 2); }
  ui.selBtns.addEventListener('scroll', selMore, { passive: true });
  ui.selBtns.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !G) return;
    runSelAct(b.dataset.act);
  });
  // ---- PC HUD, version 2 (owner's list of 2026-12-15, items 7 and 8; computers, both modes, looks and input only) ----------
  // The bottom command strip (#cmdStrip) replaces the floating selection panel on computers: one bar along the foot of the
  // battlefield, the same for a structure, one unit or an army. Left: a portrait, the name, health. Middle (several units):
  // a picture per unit type with its count (click: only that type; right-click or Shift+click: drop that type). Right: the
  // commands, every one always in its place and greyed when it does not apply, the active stance lit, a tooltip with the
  // command's name and key. ?hud=old: the panel as it was. The orders are the panel's own (runSelAct, setStance).
  const CMD_SVG = {
    hunt: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    guard: '<path d="M12 3l7 3v5c0 4.6-3 8-7 10-4-2-7-5.4-7-10V6z"/>',
    span: '<path d="M2.5 15l9.5-4.5 9.5 4.5-9.5 4.5z"/><path d="M12 2v6M9 13l6 3M15 13l-6 3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    svc: '<path d="M14.5 4.5a4.5 4.5 0 0 0-4.2 6l-6.8 6.8 2.2 2.2 6.8-6.8a4.5 4.5 0 0 0 6-4.2l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    release: '<path d="M4 12h11M11 7l5 5-5 5"/><path d="M19 4v16"/>',
    deploy: '<path d="M4 18h16M7 18V10l5-4 5 4v8"/><path d="M10 18v-4h4v4"/>',
    unload: '<path d="M12 3v11M7 9l5 5 5-5"/><path d="M4 19h16"/>',
    dropat: '<path d="M12 3v9M8 8l4 4 4-4"/><path d="M3 17l9-4 9 4-9 4z"/>',
    exit: '<path d="M10 4H5v16h5"/><path d="M11 12h9M16 8l4 4-4 4"/>',
    rally: '<path d="M6 21V3"/><path d="M6 4h11l-3 4 3 4H6"/>',
    norally: '<path d="M6 21V3"/><path d="M6 4h11l-3 4 3 4H6"/><path d="M3 21L21 3"/>',
    primary: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
    upgrades: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
    tunnel: '<path d="M3 20V12a9 9 0 0 1 18 0v8"/><path d="M8 20v-7a4 4 0 0 1 8 0v7"/>',
    st_guard: '<path d="M12 3l7 3v5c0 4.6-3 8-7 10-4-2-7-5.4-7-10V6z"/>',
    st_aggressive: '<path d="M4 20L20 4M14 4h6v6"/><path d="M4 14l6 6"/>',
    st_hold: '<path d="M7 21V4M7 4h10v7H7"/><path d="M4 21h6"/>',
    st_holdfire: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  };
  const CMD_KEY = { guard: 'guard', span: 'span', stop: 'stop', release: 'release', dropat: 'dropat' };
  const CMD_NAME = { hunt: 'Attack', guard: 'Guard', span: 'Attack ground', stop: 'Stop', svc: 'Repair', release: 'Release', deploy: 'Deploy', unload: 'Unload',
    dropat: 'Unload at', exit: 'Exit', rally: 'Rally point', norally: 'Remove rally point', primary: 'Set primary', upgrades: 'Research', tunnel: 'Tunnel' };
  const CMD_TIP = { hunt: 'Attack: send the selected units at the enemy base', guard: 'Guard: pick a spot or a unit to protect', span: 'Attack ground: fire at the ground you pick',
    stop: 'Stop: stay where you are', svc: 'Repair: drive damaged vehicles to the Service Depot', deploy: 'Deploy', unload: 'Unload here', dropat: 'Unload at: pick where to land the cargo',
    exit: 'Leave the building', primary: 'Set primary: new units come out of this building', upgrades: 'Research: upgrades made in this building', tunnel: 'Tunnel Network' };
  const keyOf = (act) => { const id = act.startsWith('st_') ? 'stance' : CMD_KEY[act]; if (!id || typeof Keys !== 'object') return ''; const k = Keys.binds(id)[0]; return k ? Keys.label(k) : ''; };
  let cmdEl = null, cmdSig = '', cmdKey = '', cmdT = 0;
  function cmdInit() {
    cmdEl = document.createElement('div'); cmdEl.id = 'cmdStrip'; cmdEl.hidden = true;
    // Three zones, left to right: the selection (who, then its types or the structure's production), the common orders (the
    // middle, the largest buttons), then stances and special abilities.
    cmdEl.innerHTML = '<div class="cs-left"><div class="cs-who"><img class="cs-pic" decoding="sync" alt=""><div class="cs-id"><b class="cs-name"></b><span class="cs-sub"></span><span class="cs-hp"><i></i><em></em></span></div></div>'
      + '<div class="cs-mid"></div></div><div class="cs-cmds" role="group" aria-label="Orders"></div><div class="cs-right" role="group" aria-label="Stance and abilities"></div>';
    document.body.append(cmdEl);
    const tipOf = (b) => b.dataset.tip;
    cmdEl.addEventListener('click', (e) => {
      if (!G) return;
      if (e.target.closest('[data-more]')) { typesOpen(!typesEl || typesEl.hidden); Sound.play('click'); return; }
      const t = e.target.closest('[data-type]');
      if (t) { pickType(t.dataset.type, e.shiftKey); Sound.play('click'); return; }
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const a = b.dataset.act;
      if (a.startsWith('st_')) { const us = stanceUnits(); if (us.length) { setStance(us, a.slice(3)); Sound.play('click'); } }
      else runSelAct(a);
      cmdSig = '';
    });
    cmdEl.addEventListener('contextmenu', (e) => { e.preventDefault(); const t = e.target.closest('[data-type]'); if (t && G) { pickType(t.dataset.type, true); Sound.play('click'); } });
    const tip = document.createElement('div'); tip.id = 'csTip'; tip.hidden = true; document.body.append(tip);
    cmdEl.addEventListener('mouseover', (e) => {
      const b = e.target.closest('[data-tip]'); if (!b) return;
      tip.textContent = tipOf(b); tip.hidden = false;
      const r = b.getBoundingClientRect();
      tip.style.left = Math.round(Math.max(4, Math.min(window.innerWidth - tip.offsetWidth - 4, r.left + r.width / 2 - tip.offsetWidth / 2))) + 'px';
      tip.style.top = Math.round(r.top - tip.offsetHeight - 6) + 'px';
    });
    cmdEl.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tip]') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-tip]') === e.target.closest('[data-tip]'))) tip.hidden = true; });
    cmdEl.addEventListener('click', () => { tip.hidden = true; }, true);
  }
  const stanceUnits = () => G.selection.filter((u) => u.alive && u.team === G.me && u.kind === 'unit' && u.cls !== 'air' && !u.def.harvester && !u.def.lift && (u.def.weapon || u.def.wing || u.def.demo));
  // A unit type picked out of the selection: only it (drop false) or all but it (drop true).
  function pickType(type, drop) {
    const sel = G.selection.filter((e) => e.alive), keep = sel.filter((e) => (e.type === type) !== !!drop);
    if (keep.length) select(keep);
  }
  const esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function cmdBtn(act, label, on, pressed, extra) {
    const k = keyOf(act), tip = (CMD_TIP[act] || label) + (k ? ` (${k})` : '') + (on ? '' : ' — not available for this selection');
    return `<button type="button" data-act="${act}" data-tip="${esc2(tip)}"${on ? '' : ' disabled'}${pressed ? ' aria-pressed="true"' : ''} class="cs-b${extra ? ' ' + extra : ''}">`
      + `<svg viewBox="0 0 24 24" aria-hidden="true">${CMD_SVG[act] || ''}</svg><small>${esc2(label)}</small>${k ? `<kbd>${esc2(k)}</kbd>` : ''}</button>`;
  }
  // Rank insignia (original): one to three gold chevrons for Veteran I-III, a star over two chevrons for Elite (VET.names).
  // Portraits (round 4): illustrated pictures for the HUD only, independent of the battlefield's drawing. portraits/manifest.json
  // names what exists, by "<faction>/<type>" (or "<faction>/<type>-strip" for the selection strip's wider crop); anything not
  // listed falls back to the production picture (tabCameoURL). See portraits/README.md for the naming and sizes.
  const Portraits = { map: null, get(type, fac, use) { const m = this.map; return m ? (use && m[fac + '/' + type + '-' + use]) || m[fac + '/' + type] || m['any/' + type] : null; },
    url(type, fac, use) { const e = this.get(type, fac, use); return e ? 'portraits/' + e.file + (e.v ? '?v=' + e.v : '') : null; },
    // ('tile', Phase 2.5: group tiles, queue thumbnails and the type list use <key>-tile, a closer crop of the face and kit, where
    // portraits/ has one; otherwise the picture itself)
    // focus (Phase 2.4, illustrated infantry: the lead face, fractions of the picture): boxes narrower than its 16:10 (group
    // tiles, queue thumbnails: about 1.15:1, so 72% of the width shows) slide their crop to put the face at 42% across, left
    // of the count badge in their top-right corner
    pos(type, fac, use) { const e = HUD4 && this.get(type, fac, use); if (!e || !e.focus) return ''; const v = 0.72, x = Math.min(1, Math.max(0, (e.focus[0] - 0.42 * v) / (1 - v)));
      return `${Math.round(x * 100)}% ${Math.round(e.focus[1] * 100)}%`; },   // (v: a replaced picture's stamp, tools/portraits.js)
    // Phase 2.6 (the blank group tiles): a side's portraits are fetched and decoded once, as soon as its faction is first shown
    // (battle start, a faction change), and kept, so a tile, queue picture or card made later never waits on the network or a decode.
    // The <img>s the HUD makes also say decoding="sync": a picture is painted with the tile it is in, never a frame after it.
    // Phase 2.8 (memory): what is kept is by faction, and a new battle (startGame, also the menu's backdrop after a mission) lets
    // go of every other faction's pictures, so at most the factions on screen in one battle stay decoded (some 20 to 32 MB each),
    // not all three for the rest of the session. Pictures let go come back from the browser's cache when next needed.
    warm: new Set(), held: {},
    warmUp(fac) { if (!this.map || !fac || this.warm.has(fac)) return; this.warm.add(fac); const list = this.held[fac] = [];
      for (const k of Object.keys(this.map)) if (k.startsWith(fac + '/') || k.startsWith('any/')) { const e = this.map[k], im = new Image(); im.decoding = 'async'; im.onerror = () => this.drop(e.file); im.src = 'portraits/' + e.file + (e.v ? '?v=' + e.v : ''); if (im.decode) im.decode().catch(() => {}); list.push(im); } },
    // (Phase 2.11) A picture the manifest lists but that will not load (a missing or broken file) leaves the manifest, so its card,
    // tile or strip falls back to the production picture, as for one never listed, instead of staying blank.
    drop(file) { const m = this.map; if (!m) return; let n = 0; for (const k of Object.keys(m)) if (m[k].file === file) { delete m[k]; n++; } if (n) { cameoSig.T = ''; cmdSig = ''; } },
    keepOnly(fac) { for (const f of [...this.warm]) if (f !== fac) { this.warm.delete(f); for (const im of this.held[f] || []) im.src = ''; delete this.held[f]; } },
    get decoded() { let n = 0; for (const f in this.held) for (const im of this.held[f]) n += im.naturalWidth * im.naturalHeight * 4; return n; } };
  if (HUD4) fetch('portraits/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.items) { Portraits.map = j.items; if (typeof G !== 'undefined' && G && G.teams && G.teams[G.me]) Portraits.warmUp(G.teams[G.me].faction); cameoSig.T = ''; cmdSig = ''; } }).catch(() => {});
  const pcPic = (type, fac, v, use) => { if (HUD4 && Portraits.map) Portraits.warmUp(fac); return (HUD4 && Portraits.url(type, fac, use)) || tabCameoURL(type, fac, v, HUD4); };
  const pcImg = (type, fac, v, use) => { const o = Portraits.pos(type, fac, use); return `<img src="${pcPic(type, fac, v, use)}"${o ? ` style="object-position:${o}"` : ''} decoding="sync" alt="">`; };
  // Crew rank titles (round 4, presentation only): each veterancy level (VET: Recruit, Veteran, Veteran II, Veteran III, Elite)
  // shown as a rank, by faction and by who serves: infantry, a vehicle or ship's crew (its commander's rank), aircraft pilots.
  // Thresholds, bonuses and kill credit are VET's, unchanged.
  const RANK_TITLES = {
    allies: { inf: ['Private', 'Corporal', 'Sergeant', 'Staff Sergeant', 'Master Sergeant'], veh: ['Corporal', 'Sergeant', 'Staff Sergeant', 'Sergeant First Class', 'Master Sergeant'], air: ['Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel'] },
    soviets: { inf: ['Private', 'Lance Corporal', 'Junior Sergeant', 'Sergeant', 'Senior Sergeant'], veh: ['Junior Sergeant', 'Sergeant', 'Senior Sergeant', 'Sergeant Major', 'Warrant Officer'], air: ['Lieutenant', 'Senior Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel'] },
    rebels: { inf: ['Fighter', 'Senior Fighter', 'Team Leader', 'Squad Leader', 'Veteran Commander'], veh: ['Driver', 'Gunner', 'Crew Leader', 'Section Leader', 'Veteran Commander'], air: ['Pilot', 'Senior Pilot', 'Flight Leader', 'Squadron Leader', 'Veteran Commander'] },   // (4.1, Taylor: grounded paramilitary ranks)
  };
  const rankTitle = (u, r) => { const t = RANK_TITLES[u.faction] || RANK_TITLES.allies, k = u.cls === 'inf' ? 'inf' : u.cls === 'air' ? 'air' : 'veh'; return t[k][Math.max(0, Math.min(4, r))]; };
  function insignia(r) {
    if (!r) return '';
    const chev = (y) => `<path d="M4 ${y}l8 -4 8 4" />`;
    const body = r >= VET.at.length ? '<path d="M12 2.5l1.6 3.4 3.7.4-2.8 2.5.8 3.6L12 10.6 8.7 12.4l.8-3.6-2.8-2.5 3.7-.4z" fill="currentColor" stroke="none"/>' + chev(17) + chev(21.5)
      : [10, 15, 20].slice(0, r).map(chev).join('');
    return `<svg class="cs-ins" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  }
  // The weapon a unit card reports: its main gun (a support unit with none: its second).
  const cardWeapon = (u) => u.def.weapon || u.def.weapon2 || u.def.gun || null;
  // Research done for this unit type (UPGRADES with an effect on it).
  const unitUpgrades = (u) => { const T = G.teams[u.team]; if (!T || !T.upgrades) return []; return Object.keys(T.upgrades).filter((id) => UPGRADES[id] && UPGRADES[id].fx && (UPGRADES[id].units || []).includes(u.type)).map((id) => UPGRADES[id]); };
  // One unit: its combat record (kills, rank progress), its numbers, research and states. Every value from the world as it stands.
  function unitCard(u) {
    const w = cardWeapon(u), r = u.rank || 0, ranked = typeof gainsRank === 'function' && gainsRank(u);
    const S = u.sq && typeof squadOf === 'function' ? squadOf(u) : null, worth = Math.max(0, (S ? S.kw : (u.killWorth || 0)) - (u.hkw || 0));   // (R4: kills its side did not see are not shown, u.hk/u.hkw)
    let rec = `<span class="cc-k" data-tip="Confirmed kills: enemy units and structures this ${u.cls === 'inf' ? 'soldier' : 'unit'} destroyed"><em>KILLS</em><b>${Math.max(0, (u.kills || 0) - (u.hk || 0))}</b></span>`;
    if (ranked) {
      if (r < VET.at.length) {
        const lo = r ? VET.at[r - 1] * u.def.cost : 0, hi = VET.at[r] * u.def.cost, f = Math.max(0, Math.min(1, (worth - lo) / (hi - lo)));
        rec += `<span class="cc-xp" data-tip="${esc2(`Rank progress: $${Math.floor(worth)} of enemies destroyed; ${HUD4 ? `${rankTitle(u, r + 1)} (${VET.names[r + 1]})` : VET.names[r + 1]} at $${hi}${S ? ' (shared by the squad)' : ''}`)}"><em>NEXT ${esc2((HUD4 ? rankTitle(u, r + 1) : VET.names[r + 1]).toUpperCase())}</em><i style="--p:${f.toFixed(3)}"></i></span>`;
      } else rec += `<span class="cc-xp cc-max" data-tip="Elite: the top rank; it mends itself when out of combat"><em>${HUD4 ? esc2(rankTitle(u, 4).toUpperCase()) + ' · ' : ''}ELITE · SELF-REPAIR</em><i style="--p:1"></i></span>`;
    }
    let stats = '';
    if (w) {
      const dmg = Math.round(w.dmg * VET.fire[r] * 10) / 10, burst = w.burst > 1 ? `×${w.burst}` : '', rng = Math.round(wRange(u, w) / CELL * 10) / 10;
      stats = `<span data-tip="${esc2(`Damage a shot${burst ? `, ${w.burst} shots a burst` : ''}${r ? ` (rank bonus included; base ${w.dmg})` : ''}. Warhead ${w.wh}`)}"><em>DMG</em><b>${dmg}${burst}</b></span>`
        + `<span data-tip="${esc2(`Attack range in cells${r ? ` (rank bonus included; base ${Math.round(w.range / CELL * 10) / 10})` : ''}`)}"><em>RANGE</em><b>${rng}</b></span>`;
    }
    stats += `<span data-tip="Armour class: what its warheads are weighed against"><em>ARMOR</em><b>${esc2(u.def.armor || '-')}</b></span>`;
    const tags = [];
    for (const up of unitUpgrades(u)) tags.push(['up', up.name, `${up.name}: ${up.desc || 'researched'}`]);
    if (u.def.wing) tags.push(['st', `${u.deck}/${u.def.wing.n} jets ready`, 'Carrier jets ready for launch']);
    if (u.def.wing && u.spare !== undefined) tags.push([u.spare ? 'st' : 'bad', `${u.spare} spare`, 'Spare jets below deck, to replace losses. Restocked beside a Naval Yard']);
    if (u.def.carry) tags.push(['st', `${(u.cargo || []).length}/${u.def.carry} aboard`, 'Passengers aboard']);
    if (u.inHouse) tags.push(['st', 'Garrisoned', 'Firing from a building']);
    if (u.burnT > 0) tags.push(['bad', 'Burning', 'On fire: losing health']);
    if (u.stance === 'prone') tags.push(['st', 'Prone', 'Under fire: crawling']);
    if (u.def.radar) tags.push(['st', 'Radar', 'Keeps your radar online']);
    if (u.def.deploys) tags.push(['st', 'Deployable', 'Can set up as a structure']);
    if (u.hp < u.maxHp * 0.5 && u.cls === 'veh') tags.push(['bad', 'Needs repair', 'Below half health: a Service Depot repairs it']);
    const tg = tags.slice(0, 4).map(([k, t, tip]) => `<span class="cc-tag cc-${k}" data-tip="${esc2(tip)}">${esc2(t)}</span>`).join('');
    return `<div class="cs-card"><div class="cc-rec">${rec}</div><div class="cc-stats">${stats}</div>${tg ? `<div class="cc-tags">${tg}</div>` : ''}</div>`;
  }
  // One structure of yours: what it makes (with the queue), its research, and its standing (primary, rally, power).
  function bldCard(b, prod) {
    const T = G.teams[G.me], fac = T.faction, v = T.variant;
    let html = '';
    if (prod && !prod.research) {
      const q = prod.queue || [], groups = [];
      for (const it of q.slice(1)) { const g = groups.find((x) => x.type === it.type); if (g) g.n++; else groups.push({ type: it.type, n: 1 }); }
      const thumbs = groups.slice(0, 5).map((g) => `<span class="cc-q" data-tip="${esc2(`${nameOf(g.type, fac)} × ${g.n} queued`)}">${pcImg(g.type, fac, v, 'tile')}${g.n > 1 ? `<b>${g.n}</b>` : ''}</span>`).join('');
      html += `<div class="cs-prod">${pcImg(prod.type, fac, v)}<span>${esc2(nameOf(prod.type, fac))}${prod.hold ? ' <small>ON HOLD</small>' : ''}</span><i style="--p:${prod.p.toFixed(3)}"${prod.hold ? ' data-hold' : ''}></i><em>${prod.ready ? 'READY' : Math.floor(prod.p * 100) + '%'}</em></div>`;
      if (thumbs) html += `<div class="cc-queue" data-tip="Queued here"><em>QUEUE</em>${thumbs}</div>`;
    }
    const r = typeof labIn === 'function' && typeof hasLab === 'function' && hasLab(T, b.type) ? labIn(T, b) : null;
    if (r) { const up = UPGRADES[r.id] || {}; html += `<div class="cs-prod cs-res" data-tip="${esc2(up.desc || 'Research')}"><svg viewBox="0 0 24 24" aria-hidden="true">${CMD_SVG.upgrades}</svg><span>${esc2(up.name || 'Research')}</span><i style="--p:${(r.progress || 0).toFixed(3)}"></i><em>${Math.floor((r.progress || 0) * 100)}%</em></div>`; }
    if (!html) html = b.buildT < 1 ? `<div class="cs-prod"><span>Under construction</span><i style="--p:${b.buildT.toFixed(3)}"></i><em>${Math.floor(b.buildT * 100)}%</em></div>`
      : (b.type === 'cy' || Object.values(UNIT_DEFS).some((d) => d.producer === b.type)) ? '<div class="cs-stats cs-idle">Nothing in production</div>' : '';
    const tags = [];
    if (b.primary || (producersOfType(b).length > 1 && activeProducer(b) === b)) tags.push(['up', 'Primary', 'New units come out of this building']);
    if (b.rally) tags.push(['st', 'Rally set', 'New units gather at its rally point']);
    if (b.def.power < 0 && T.low) tags.push(['bad', 'Low power', 'Not enough power: production and defences are slowed']);
    if (b.def.power > 0) tags.push(['st', `+${b.def.power} power`, 'Power it supplies']);
    if (b.sellT > 0) tags.push(['bad', 'Selling', 'Being sold']);
    const tg = tags.slice(0, 3).map(([k, t, tip]) => `<span class="cc-tag cc-${k}" data-tip="${esc2(tip)}">${esc2(t)}</span>`).join('');
    return `<div class="cs-card cs-bcard">${html}${tg ? `<div class="cc-tags">${tg}</div>` : ''}</div>`;
  }
  // Every type in a large selection, in a list over the strip (the +N tile): click a row for only those units, right-click or
  // Shift+click to drop them. Follows the selection while open; closes when the selection has one type or none.
  let typesEl = null, typesSig = '';
  function typesOpen(on) {
    if (!on) { if (typesEl) typesEl.hidden = true; return; }
    if (!typesEl) {
      typesEl = document.createElement('div'); typesEl.id = 'csTypes'; typesEl.hidden = true;
      const pick = (e, drop) => { const r = e.target.closest('[data-type]'); if (!r || !G) return false; e.preventDefault(); pickType(r.dataset.type, drop); Sound.play('click'); return true; };
      typesEl.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) { typesOpen(false); return; } pick(e, e.shiftKey); });
      typesEl.addEventListener('contextmenu', (e) => { e.preventDefault(); pick(e, true); });
      document.body.append(typesEl);
    }
    typesSig = ''; typesEl.hidden = false; typesFill();
  }
  function typesFill() {
    if (!typesEl || typesEl.hidden) return;
    const sel = G && !G.over ? G.selection.filter((e) => e.alive) : [];
    const types = new Map(); for (const e of sel) { const t = types.get(e.type) || { type: e.type, faction: e.faction, n: 0, hp: 0, vets: 0 }; t.n++; t.hp += e.hp / e.maxHp; if (e.rank) t.vets++; types.set(e.type, t); }
    if (types.size < 2) { typesOpen(false); return; }
    const list = [...types.values()].sort((a, b) => b.n - a.n), v = G.teams[G.me] && G.teams[G.me].variant;
    const sig = list.map((t) => t.type + t.n + Math.round(t.hp / t.n * 20) + t.vets).join();
    if (sig === typesSig) return;
    typesSig = sig;
    typesEl.dataset.faction = G.teams[G.me] ? G.teams[G.me].faction : '';
    typesEl.innerHTML = `<p class="ct-head"><b>${sel.length} units · ${list.length} types</b><small>Click: only these · Right-click: drop</small><button type="button" data-x aria-label="Close">✕</button></p><div class="ct-list">`
      + list.map((t) => { const h = t.hp / t.n; return `<button type="button" class="ct-row" data-type="${t.type}">${pcImg(t.type, t.faction, v, 'tile')}<span>${esc2(nameOf(t.type, t.faction))}${t.vets ? `<small>${t.vets} veteran${t.vets > 1 ? 's' : ''}</small>` : ''}</span><b>×${t.n}</b><i style="--p:${h.toFixed(3)}" data-state="${h > 0.5 ? 'ok' : h > 0.25 ? 'warn' : 'low'}"></i></button>`; }).join('') + '</div>';
  }
  function updateCmdStrip() {
    if (!cmdEl) cmdInit();
    const sel = G && !G.over ? G.selection.filter((e) => e.alive) : [];
    if (typesEl && !typesEl.hidden) typesFill();
    if (!sel.length || G.spectate || (typeof Replay === 'object' && Replay.playing)) { if (!cmdEl.hidden) { cmdEl.hidden = true; document.body.classList.remove('cs-on'); } cmdSig = ''; typesOpen(false); return; }
    if (cmdEl.hidden) { cmdEl.hidden = false; document.body.classList.add('cs-on'); }
    // At most 10 full refreshes a second while the selection stays the same (health, production and kills change slowly);
    // a new selection, an order from the strip (cmdSig cleared) or an aim mode refreshes at once.
    const now = performance.now(), selKey = sel.length + ':' + (sel[0] && sel[0].id) + ':' + (sel[sel.length - 1] && sel[sel.length - 1].id) + ':' + !!aimSpan + !!aimDrop;
    if (cmdSig && selKey === cmdKey && now - cmdT < 100) return;
    cmdKey = selKey; cmdT = now;
    cmdEl.dataset.faction = G.teams[G.me] ? G.teams[G.me].faction : '';
    const one = sel.length === 1 ? sel[0] : null, own = sel.filter((e) => e.team === G.me);
    const bld = one && one.kind === 'bld' ? one : null, mine = !!own.length;
    const btns = selButtons(), has = new Map(btns.map(([a, l]) => [a, l]));
    // who: portrait, name, sub line, health
    const hp = one ? one.hp / one.maxHp : sel.reduce((s, e) => s + e.hp / e.maxHp, 0) / sel.length;
    const lead = one || sel.reduce((m, e) => (sel.filter((x) => x.type === e.type).length > sel.filter((x) => x.type === m.type).length ? e : m), sel[0]);
    const types = new Map(); for (const e of sel) { const t = types.get(e.type) || { type: e.type, faction: e.faction, n: 0, hp: 0, kind: e.kind }; t.n++; t.hp += e.hp / e.maxHp; types.set(e.type, t); }
    const name = one ? (one.kind === 'bld' ? nameOf(one.type, one.faction) : one.def.name) : `${sel.length} selected`;
    let sub = '';
    if (one && one.kind === 'unit') sub = typeof gainsRank === 'function' && gainsRank(one) && HUD4 ? rankTitle(one, one.rank || 0) : one.rank ? VET.names[one.rank] || `Rank ${one.rank}` : (typeof gainsRank === 'function' && gainsRank(one) ? 'Recruit' : '');
    else if (!one) { const vets = sel.filter((e) => e.rank).length; sub = `${types.size} type${types.size > 1 ? 's' : ''}` + (vets ? ` · ${vets} veteran${vets > 1 ? 's' : ''}` : '') + (sel.some((e) => e.team !== G.me) ? ' · not yours' : ''); }
    if (one && one.def.wing) sub = `${one.deck}/${one.def.wing.n} ready · ${one.spare === undefined ? '' : one.spare + ' spare · '}${sub}`;
    if (one && one.team !== G.me) sub = (sub ? sub + ' · ' : '') + (alliedSides(one.team, G.me) ? 'Ally' : 'Enemy');
    if (lastSeen(one)) sub = (sub ? sub + ' · ' : '') + 'LAST SEEN';   // (R2: a remembered picture: its health and owner as last seen)
    // production in a selected structure of yours: what it makes now and its progress
    let prod = null;
    if (bld && bld.team === G.me && bld.buildT >= 1) {
      const T = G.teams[G.me];
      if (bld.type === 'cy') { const q = T.queues.structure || T.queues.defense; if (q) prod = { type: q.type, p: q.progress, n: 1, ready: q.ready }; }
      else for (const cat of ['infantry', 'vehicle', 'heli', 'jet', 'naval']) {
        const list = T.queues[cat] || []; const it = list.length ? activeItem(T, cat) : null;
        if (it && UNIT_DEFS[it.type] && UNIT_DEFS[it.type].producer === bld.type && activeProducer(bld) === bld) { prod = { type: it.type, p: it.progress, n: list.length, queue: list, hold: !!(it.held || it.stalled) }; break; }
      }
      const r = typeof labIn === 'function' && hasLab(T, bld.type) ? labIn(T, bld) : null;
      if (r) prod = prod || { research: true, p: r.progress || 0 };
    }
    // the commands: units (one fixed set, greyed when it does not apply) or a structure's
    let cmds = '', right = '';
    if (bld) {
      const isMine = bld.team === G.me, built = bld.buildT >= 1;
      cmds += cmdBtn('rally', 'Rally', isMine && has.has('rally'), false, 'cs-main');
      if (has.has('norally')) cmds += cmdBtn('norally', 'No rally', true, false, 'cs-main');
      cmds += cmdBtn('primary', 'Primary', isMine && has.has('primary'), has.get('primary') === 'PRIMARY ✓', 'cs-main');
      right += cmdBtn('upgrades', 'Research', isMine && built && has.has('upgrades'), false, 'cs-sp');
      if (has.has('tunnel')) right += cmdBtn('tunnel', has.get('tunnel').replace('TUNNEL', 'Tunnel'), true, false, 'cs-sp');
      if (has.has('deploy')) right += cmdBtn('deploy', has.get('deploy') === 'PACK UP' ? 'Pack up' : 'Deploy', true, false, 'cs-sp');
    } else {
      // the common orders: the four most used first and largest, then the two support orders, smaller
      cmds += cmdBtn('hunt', 'Attack', mine && has.has('hunt'), false, 'cs-main') + cmdBtn('guard', 'Guard', mine && has.has('guard'), false, 'cs-main')
        + cmdBtn('span', 'Attack ground', mine && has.has('span'), !!aimSpan, 'cs-main') + cmdBtn('stop', 'Stop', mine && has.has('stop'), false, 'cs-main')
        + '<span class="cs-gap"></span>' + cmdBtn('svc', 'Repair', mine && has.has('svc'), false, 'cs-sub2') + cmdBtn('release', 'Release', mine && has.has('release'), false, 'cs-sub2');
      for (const a of ['deploy', 'unload', 'dropat', 'exit']) if (has.has(a)) right += cmdBtn(a, a === 'deploy' ? (has.get(a) === 'PACK UP' ? 'Pack up' : 'Deploy') : CMD_NAME[a], true, a === 'dropat' && !!aimDrop, 'cs-sp');
      const su = STANCE_UI ? stanceUnits() : [], ss = new Set(su.map(stanceOf)), cur = ss.size === 1 ? [...ss][0] : null;
      right = '<span class="cs-stance" role="group" aria-label="Stance"><em class="cs-lab">STANCE</em>' + STANCE_ORDER.map((k) => {
        const tip = STANCE_NAME[k] + (keyOf('st_' + k) ? ` (${keyOf('st_' + k)} cycles)` : '') + (su.length ? (ss.size > 1 && ss.has(k) ? ' — some of the selection' : '') : ' — not available for this selection');
        return `<button type="button" data-act="st_${k}" data-tip="${esc2(tip)}"${su.length ? '' : ' disabled'}${cur === k ? ' aria-pressed="true"' : ''} class="cs-b cs-st${ss.size > 1 && ss.has(k) ? ' cs-part' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${CMD_SVG['st_' + k]}</svg><small>${STANCE_NAME[k].replace('Hold position', 'Hold')}</small></button>`;
      }).join('') + '</span>' + (right ? '<span class="cs-sps">' + right + '</span>' : '');
    }
    if (bld && right) right = '<span class="cs-sps">' + right + '</span>';
    // the middle: unit types with counts (several selected), or a structure's production
    let mid = '';
    if (!one) {
      const list = [...types.values()].sort((a, b) => b.n - a.n);
      mid = list.map((t) => { const h = t.hp / t.n; return `<button type="button" class="cs-type" data-type="${t.type}" data-tip="${esc2(`${nameOf(t.type, t.faction)} × ${t.n}: click for only these, right-click or Shift+click to drop them`)}">`
        + `${pcImg(t.type, t.faction, G.teams[G.me] && G.teams[G.me].variant, 'tile')}<b>×${t.n}</b><i style="--p:${h.toFixed(3)}" data-state="${h > 0.5 ? 'ok' : h > 0.25 ? 'warn' : 'low'}"></i></button>`; }).join('');
    } else if (bld && bld.team === G.me) {
      mid = bldCard(bld, prod);
    } else if (one && one.kind === 'unit') {
      mid = unitCard(one);
    } else if (prod) {
      mid = prod.research ? `<div class="cs-prod"><span>${esc2(prod.name)}</span><i style="--p:${prod.p.toFixed(3)}"></i><em>${Math.floor(prod.p * 100)}%</em></div>`
        : `<div class="cs-prod">${pcImg(prod.type, G.teams[G.me].faction, G.teams[G.me].variant)}<span>${esc2(nameOf(prod.type, G.teams[G.me].faction))}${prod.n > 1 ? ` <small>+${prod.n - 1} queued</small>` : ''}</span><i style="--p:${prod.p.toFixed(3)}"></i><em>${prod.ready ? 'READY' : Math.floor(prod.p * 100) + '%'}</em></div>`;
    } else if (bld && bld.team === G.me && bld.buildT >= 1 && (bld.type === 'cy' || Object.values(UNIT_DEFS).some((d) => d.producer === bld.type))) {
      mid = '<div class="cs-stats cs-idle">Nothing in production</div>';
    } else if (bld && bld.team === G.me && bld.buildT < 1) {
      mid = `<div class="cs-prod"><span>Under construction</span><i style="--p:${bld.buildT.toFixed(3)}"></i><em>${Math.floor(bld.buildT * 100)}%</em></div>`;
    } else if (one && one.kind === 'unit' && one.def.weapon) {
      const w = one.def.weapon; mid = `<div class="cs-stats"><span>Range <b>${Math.round(w.range / CELL * 10) / 10}</b></span><span>Damage <b>${w.dmg}</b></span><span>Armour <b>${one.def.armor || '-'}</b></span></div>`;
    }
    const all = cmds + right;
    const sig = [name, sub, Math.round(hp * 100), one ? one.type : '', [...types.values()].map((t) => t.type + t.n + Math.round(t.hp / t.n * 20)).join(), all.length, all.split('aria-pressed').length, all.split('disabled').length, all.split('cs-part').length, mid, prod ? Math.floor(prod.p * 100) : '', bld ? Math.floor(bld.buildT * 100) : '', !!aimSpan, !!aimDrop].join('|');
    if (sig === cmdSig) return;
    cmdSig = sig;
    const pic = cmdEl.querySelector('.cs-pic'), src = pcPic(lead.type, lead.faction, G.teams[G.me] && G.teams[G.me].variant, 'strip');
    if (pic.getAttribute('src') !== src) pic.src = src;
    pic.style.objectPosition = Portraits.pos(lead.type, lead.faction, 'strip');
    cmdEl.querySelector('.cs-name').textContent = name;
    cmdEl.querySelector('.cs-sub').innerHTML = (one && one.kind === 'unit' ? insignia(one.rank || 0) : '') + esc2(sub);
    const hpEl = cmdEl.querySelector('.cs-hp'); hpEl.style.setProperty('--p', Math.max(0, hp).toFixed(3)); hpEl.dataset.state = hp > 0.5 ? 'ok' : hp > 0.25 ? 'warn' : 'low';
    hpEl.querySelector('em').textContent = one ? `${Math.ceil(one.hp)} / ${one.maxHp}` : `${Math.round(hp * 100)}%`;
    const midEl = cmdEl.querySelector('.cs-mid');
    // (Phase 2.4 fix: the middle is rebuilt whenever health or progress moves; fresh <img>s could show blank until decoded, so
    // a picture already shown is carried over into the new markup rather than loaded again)
    const keep = new Map(); for (const im of midEl.querySelectorAll('img')) { const k = im.getAttribute('src'); if (!keep.has(k)) keep.set(k, []); keep.get(k).push(im); }
    midEl.innerHTML = mid;
    if (keep.size) for (const im of midEl.querySelectorAll('img')) { const old = keep.get(im.getAttribute('src')); const o = old && old.shift(); if (o) { o.style.cssText = im.style.cssText; im.replaceWith(o); } }
    cmdEl.querySelector('.cs-cmds').innerHTML = cmds;
    cmdEl.querySelector('.cs-right').innerHTML = right;
    // more types than fit: the last ones folded into a +N tile (click: select only the folded types)
    const tiles = [...midEl.querySelectorAll('.cs-type')];
    if (tiles.length > 1 && midEl.scrollWidth > midEl.clientWidth + 1) {
      const more = document.createElement('button'); more.type = 'button'; more.className = 'cs-type cs-more'; midEl.append(more);
      const hid = [];
      while (tiles.length > 1 && midEl.scrollWidth > midEl.clientWidth + 1) { const t = tiles.pop(); hid.unshift(t); t.remove(); }
      const n = hid.reduce((a, t) => a + (+t.querySelector('b').textContent.slice(1) || 0), 0);
      more.innerHTML = `<b>+${hid.length}</b><small>${n} units</small>`;
      more.dataset.more = '1'; more.setAttribute('aria-expanded', String(!!typesEl && !typesEl.hidden));
      more.dataset.tip = `${hid.length} more types, ${n} units: click for the whole list`;
    }
    cmdEl.classList.toggle('cs-bld', !!bld); cmdEl.classList.toggle('cs-one', !!one && !bld);
  }
  // The PC HUD's sidebar head (HUD2): credits and the battle clock on top, Menu and Objectives, then the General Rank plate
  // with its XP bar, all above the radar. The top strip is emptied (style.css body.hud2 hides it) so the battlefield runs to
  // the top of the screen.
  let objEl = null, objBtn = null, objSig = '';
  // Interface scale (PC HUD round 4, Phase 2.3; Option C, Phase 2.8, computers only): one factor, --hk, multiplies the whole HUD
  // (style.css body.hud4.hud2: the HUD unit --hu and the sidebar width --sbw, which every HUD size is drawn from), so 125% and 150%
  // are larger on every screen (before Phase 2.8 --hk only raised their caps, which 1080p and 1440p never reach). The base size still
  // follows the window's height in CSS pixels, so the operating system's display scaling and the browser's zoom are honoured as
  // they were; the battlefield's zoom and drawing scale never move with it. 'auto' is 100%, except on a native 4K screen at 100%
  // display scaling, where it is 125% (the owner's defaults: 1080p 100%, 1440p 100%, 4K 125%). Above 100% the sidebar never takes
  // more than SB_MAX (22%) of the window's width: past that the factor stops growing, so the battlefield keeps its share in narrow
  // or small windows (1080p and 1440p at 150% come out at about 140%). Recalculated on every resize (fullscreen, a window moved to a
  // screen with other scaling, browser zoom).
  let hudScale = 'auto';
  try { hudScale = localStorage.getItem('rh-hud-scale') || 'auto'; } catch (_) {}
  // A second limit (Phase 2.12, owner: three complete rows of production cards at 1080p, 150% included): above 100% the factor also
  // stops where the sidebar would show fewer than three complete rows of cards under a group heading with the support powers row
  // up. The whole sidebar grows with --hk, so that point is a fixed size of the HUD relative to the window's height: measured at
  // 1920x1080, three rows on every tab of every faction up to 1.2 (1.225 leaves two on Vehicles). SB_TALL is that size relative to the
  // HUD's own base size; where --hu and --sbw sit on their caps (a tall window: 4K at 100% display scaling) the HUD is smaller than its
  // base, so more of the factor fits; where they sit on their floors (720 CSS pixels: 1080p at Windows 150%) it is larger than SB_TALL
  // already at 100%, so 125% and 150% stay at 100% there (above it, 1.075, the Vehicles tab kept one complete row and the command
  // strip's +N type tile lay under ATTACK; at 100% two rows, the owner's allowance for that screen, and every command clear). Nothing
  // changes where the HUD already fits (4K) or at 100%.
  const SB_MAX = 0.22;
  const SB_TALL = 1.2;
  function hudScaleAuto() {
    const dpr = window.devicePixelRatio || 1, devH = Math.max(screen.height, screen.width * 9 / 16) * dpr;
    return devH >= 2000 && dpr < 1.2 ? 1.25 : 1;
  }
  // The one calculation (hudScaleK and hudScaleInfo both read it, so the factor drawn and the factor reported cannot drift apart):
  // k the factor asked for (Auto resolved), out the factor used before rounding, by which limit it was held ('width': SB_MAX,
  // 'height': SB_TALL; null where it was not held).
  function hudScaleCalc() {
    const k = hudScale === 'auto' ? hudScaleAuto() : +hudScale / 100 || 1;
    if (k <= 1) return { k, out: k, by: null };
    const sbw = Math.min(420, Math.max(262, 0.28 * innerHeight));   // (the sidebar at 100%: style.css --sbw before --hk)
    const hu = Math.min(1.4, Math.max(0.86, 0.000926 * innerHeight));   // (the HUD unit at 100%: style.css --hu before --hk)
    const rel = Math.max(sbw / (0.28 * innerHeight), hu / (0.000926 * innerHeight));   // (the HUD's size against the window's height, 1 between the clamps)
    const wLim = SB_MAX * innerWidth / sbw, hLim = SB_TALL / rel, out = Math.max(1, Math.min(k, wLim, hLim));
    return { k, out, by: out < k ? (wLim <= hLim ? 'width' : 'height') : null };
  }
  function hudScaleK() { return hudScaleCalc().out; }
  // hudScaleInfo() (Phase 2.13, read-only; also window.hudScaleInfo and __ps.hudScaleInfo, for diag.js and the tests; keep the name
  // and shape): { requested: the setting as a fraction (1.5) or 'auto', requestedK: the factor asked for (Auto resolved: 1 or 1.25),
  // effective: the factor --hk carries (rounded to 0.001 as applied; 1 where HUD4 is off), limitedBy: 'width' (the 22% width rule),
  // 'height' (the three-row rule) or null, hud4, css: { w, h } the window in CSS pixels, dpr: devicePixelRatio }.
  function hudScaleInfo() {
    const c = hudScaleCalc();
    return { requested: hudScale === 'auto' ? 'auto' : (+hudScale / 100 || 1), requestedK: c.k, effective: HUD4 ? Math.round(c.out * 1000) / 1000 : 1,
      limitedBy: HUD4 ? c.by : null, hud4: HUD4, css: { w: innerWidth, h: innerHeight }, dpr: window.devicePixelRatio || 1 };
  }
  window.hudScaleInfo = hudScaleInfo;
  function hudScaleApply() {
    if (!HUD4) return;
    const k = Math.round(hudScaleK() * 1000) / 1000;
    if (document.documentElement.style.getPropertyValue('--hk') !== String(k)) document.documentElement.style.setProperty('--hk', String(k));
    const btn = document.getElementById('hudScaleBtn'); if (btn) { btn.textContent = hudScaleLabel(); btn.title = hudScaleTitle(); }   // (the effective size follows the window: Options open while it is resized)
    try { layout(); } catch (_) {}
  }
  // The Options label. Where the screen holds the factor below the setting (Phase 2.13, owner), both are shown, short enough for
  // the button's one line: "Interface scale: 150% · 120% effective" (Auto: "Auto 125% · 120% effective"); the button's tooltip
  // says it in full ("150% requested, 120% effective: ..."). Otherwise as before. (hudScaleTitle: the tooltip, '' when not held.)
  function hudScaleLabel() {
    const i = hudScaleInfo(), req = Math.round(i.requestedK * 100), eff = Math.round(i.effective * 100);
    if (i.hud4 && eff !== req) return 'Interface scale: ' + (hudScale === 'auto' ? 'Auto ' : '') + req + '% · ' + eff + '% effective';
    const k = hudScale === 'auto' ? 'Auto (' + req + '%)' : hudScale + '%';
    return 'Interface scale: ' + k + (hudScale === '125' ? ' (recommended for 4K)' : '');
  }
  function hudScaleTitle() {
    const i = hudScaleInfo(), req = Math.round(i.requestedK * 100), eff = Math.round(i.effective * 100);
    if (!i.hud4 || eff === req) return '';
    return req + '% requested, ' + eff + '% effective: limited by this window\'s ' + (i.limitedBy === 'width' ? 'width' : 'height');
  }
  // A change of device pixel ratio alone (a window moved to a screen with other scaling, browser zoom) may come without a resize:
  // Auto reads it, so the factor and the label are made again; the query is set afresh for the new ratio each time.
  function hudScaleDprWatch() {
    if (!window.matchMedia) return;
    const mq = matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    const on = () => { if (mq.removeEventListener) mq.removeEventListener('change', on); hudScaleApply(); hudScaleDprWatch(); };
    if (mq.addEventListener) mq.addEventListener('change', on);
  }
  function hud2Init() {
    document.body.classList.add('hud2');
    if (HUD4) { document.body.classList.add('hud4'); hudScaleApply(); addEventListener('resize', hudScaleApply); hudScaleDprWatch(); }   // (a window moved to a screen with other scaling)
    const head = document.createElement('div'); head.className = 'sb-head';
    if (HUD4) { const emb = document.createElement('div'); emb.className = 'sh-emb'; emb.setAttribute('aria-hidden', 'true'); head.append(emb); }   // (the faction's insignia: style.css draws it)
    const cred = document.createElement('div'); cred.className = 'sh-cred';
    cred.innerHTML = '<small>CREDITS</small>'; cred.append(ui.credits, ui.clock);
    const row = document.createElement('div'); row.className = 'sh-row';
    ui.menuBtn.textContent = 'Menu'; ui.menuBtn.title = 'Menu: pause, options, save and quit (Esc)';
    objBtn = document.createElement('button'); objBtn.type = 'button'; objBtn.id = 'objBtn'; objBtn.className = 'tab';
    objBtn.textContent = 'Objectives'; objBtn.title = 'Objectives: how this battle is won, and where each side stands';
    objBtn.setAttribute('aria-expanded', 'false');
    objBtn.addEventListener('click', () => { objOpen(!objEl || objEl.hidden); Sound.play('click'); });
    row.append(ui.menuBtn, objBtn);
    const plate = ui.genBtn;
    plate.insertAdjacentHTML('beforeend', '<span class="gen-rk"></span><span class="gen-bar"><u></u></span>');
    head.append(cred, row, plate);
    ui.sidebar.insertBefore(head, ui.sidebar.querySelector('.sb-radar'));
  }
  function objOpen(on) {
    if (!on) { if (objEl) objEl.hidden = true; if (objBtn) objBtn.setAttribute('aria-expanded', 'false'); return; }
    if (!objEl) {
      objEl = document.createElement('div'); objEl.id = 'objPop'; objEl.hidden = true;
      objEl.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) objOpen(false); });
      document.body.append(objEl);
    }
    objSig = ''; objFill(); objEl.hidden = false; objBtn.setAttribute('aria-expanded', 'true');
  }
  function objFill() {
    if (!objEl || !G) return;
    const me = G.teams[G.me]; if (!me) return;
    const prod = (tid) => G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === tid && PRODUCTION.includes(e.type)).length;
    const rows = G.teams.map((t) => {
      const out = t.out || !inTheFight(t.id), mine = t.id === G.me, friend = !mine && !hostile(G.me, t.id);
      let st;
      if (out) st = 'Defeated';
      else if (mine || friend) { const n = prod(t.id), m = mcvsOf(t.id).length; st = `${n} production building${n === 1 ? '' : 's'}${m ? `, ${m} MCY on the move` : ''}`; }
      else st = enemyBaseKnown(G.me, t.id) ? 'Base located' : 'Not scouted';
      return { t, out, st, who: mine ? 'You' : friend ? 'Ally' : 'Enemy' };
    });
    const sig = rows.map((r) => r.t.id + r.st).join('|');
    if (sig === objSig) return;
    objSig = sig;
    objEl.innerHTML = '<p class="ob-title">Objectives<button type="button" data-x aria-label="Close">✕</button></p>'
      + '<p class="ob-goal">Destroy every enemy production building (Construction Yard, Barracks, War Factory, Helipad, Airfield) and any Mobile Construction Yard on the move.</p>'
      + '<p class="ob-goal ob-keep">Keep at least one of yours standing.</p><ul>'
      + rows.map((r) => `<li class="${r.out ? 'out' : ''}"><i style="background:${sideColour(r.t)}"></i><b>${esc(sideLabel(r.t))}</b><small>${r.who}</small><em>${r.st}</em></li>`).join('')
      + '</ul>';
  }
  function hud2Tick() {
    if (objEl && !objEl.hidden) { if (!G || G.over) objOpen(false); else objFill(); }
  }
  if (HUD2) hud2Init();
  window.__cmdStrip = () => (cmdEl ? { hidden: cmdEl.hidden, sig: cmdSig } : null);
  // A command button's order (the button, or its key: keys.js).
  function runSelAct(act) {
    const sel = G.selection.filter((x) => x.alive);
    const own = sel.filter((x) => x.team === G.me);
    const bld = sel.length === 1 && sel[0].kind === 'bld' && sel[0].team === G.me ? sel[0] : null;
    if (act === 'deploy') {
      const made = own.filter((u) => u.kind === 'unit' && u.def.deploys).map(deployFob).filter(Boolean);
      if (made.length) select(made.length === 1 ? [made[0]] : []);
      const cars = own.filter((u) => u.kind === 'unit' && u.def.command);
      if (cars.length) { commandDeploy(cars); Sound.ack('veh'); }
    } else if (act === 'hunt') {
      if (!enemyBaseKnown()) evaCalm('Enemy base not located', 4);   // pick a target, or scout first
      else { commandHunt(own.filter((u) => u.kind === 'unit' && (u.def.weapon || u.def.wing || u.cls === 'air'))); eva('Attacking enemy base'); Sound.ack('attack'); }
    }
    else if (act === 'exit') { commandExit(own.filter((u) => u.inHouse)); Sound.ack('inf'); }
    else if (act === 'unload') {
      const full = own.filter((x) => x.kind === 'unit' && x.def.carry && (x.cargo || []).length);
      for (const u of full.filter((x) => x.def.lift)) commandMove([u], u.x, u.y);
      const apcs = full.filter((x) => x.def.apc || x.def.ferry);
      if (apcs.length) commandUnload(apcs);
      Sound.ack(apcs.length ? 'veh' : 'air');
    }
    else if (act === 'dropat') { endFix(); aimDrop = own.filter((x) => x.kind === 'unit' && x.def.ferry && (x.cargo || []).length); evaCalm('Tap where to unload', 5); }
    else if (act === 'span') { endFix(); aimSpan = own.filter((u) => u.kind === 'unit' && !u.def.harvester && !u.def.lift && (u.def.weapon || u.def.wing || u.cls === 'air')); evaCalm('Tap the ground to attack', 5); }
    else if (act === 'guard') beginGuard(own.filter((u) => u.kind === 'unit' && !u.def.harvester));
    else if (act === 'stop') {
      // Stop: stay where you are, still mine (world.js commandStop). Touch screens have no Release button, so there the STOP
      // button also releases, as it always has: the units go back to the base and to the game's care (two orders, same rules).
      const us = own.filter((u) => u.kind === 'unit');
      commandStop(us); if (!STANCE_UI) commandRelease(us.filter(releasable));
    }
    else if (act === 'release') {
      const n = commandRelease(own.filter(releasable)), T = G.teams[G.me];
      if (n) { evaCalm(`${n} unit${n > 1 ? 's' : ''} released to Auto Dispatch` + (T.auto && autoDispatchAllowed(T) ? '' : ': it is off, so they wait at the base'), 4); Sound.play('click'); selSig = ''; }
    }
    else if (act === 'stance') {
      const us = own.filter((u) => u.kind === 'unit' && u.cls !== 'air' && !u.def.harvester && !u.def.lift && (u.def.weapon || u.def.wing || u.def.demo));
      const ss = new Set(us.map(stanceOf)), cur = ss.size === 1 ? [...ss][0] : null;
      const next = cur ? STANCE_ORDER[(STANCE_ORDER.indexOf(cur) + 1) % STANCE_ORDER.length] : 'guard';
      if (us.length) { setStance(us, next); Sound.play('click'); }
    }
    else if (act === 'svc') { commandRepair(own.filter((u) => canService(u) && u.hp < u.maxHp)); eva('To the Service Depot'); Sound.ack('veh'); }
    else if (act === 'primary' && bld) { setPrimary(bld); eva('Primary building set'); }
    else if (act === 'upgrades' && bld) openUpgrades(bld);
    else if (act === 'tunnel' && bld) openTunnel(bld);
    else if (act === 'rally' && bld) beginRally(bld);
    else if (act === 'norally' && bld) setRally(bld, null, null);
    else if (act === 'repair' && bld) setRepair(bld, !bld.repairing);
    else if (act === 'sell' && bld) {
      if (sellArmed === bld) { sellStructure(bld); select([]); sellArmed = null; eva('Structure sold'); Sound.play('sell'); }
      else { sellArmed = bld; setTimeout(() => { sellArmed = null; selSig = ''; }, 2500); }
    } else if (act === 'close') select([]);
    selSig = '';
    hudT = 0;
  }

  // ---------------------------------------------------------------------------
  // Menus
  // ---------------------------------------------------------------------------
  // The menu's pages: main (the command buttons), options (sound, graphics), info (credits, briefing).
  // The side and difficulty pickers live on the skirmish screen (MapSelect puts them in its setup slot).
  const setupEl = $('skirmishSetup');
  function menuView(v) { Keys.cancelCapture(); ui.menu.dataset.view = v; ui.menu.scrollTop = 0; if (v === 'controls') Keys.render(); }
  // Options → Controls (keys.js; computers, PC test build for now).
  $('controlsBtn').hidden = !Keys.NEW || isTouch;
  Keys.mount($('kbPage'));
  Keys.onChange(() => { if (ui.menu.dataset.view === 'controls') Keys.render(); });
  for (const b of ui.menu.querySelectorAll('button[data-view]')) b.addEventListener('click', () => menuView(b.dataset.view));
  function showMenu(mode) {
    ui.menu.hidden = false;
    ui.menu.dataset.mode = mode;
    menuView('main');
    ui.resumeBtn.hidden = mode !== 'pause';
    ui.quitBtn.hidden = mode !== 'pause';
    $('endPtBtn').hidden = mode !== 'pause' || !PT_END || !mission || !!Net.role || !G || !!G.over;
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
  $('aftermathBtn').addEventListener('click', () => { const o = ['low', 'standard', 'high']; amSetLevel(o[(o.indexOf(amLevel) + 1) % 3]); syncMenuChoices(); });
  $('saaLinesBtn').addEventListener('click', () => { saaLines = !saaLines; try { localStorage.setItem('rh-saa-lines', saaLines ? '1' : '0'); } catch (_) {} syncMenuChoices(); });
  $('mouseBtn').addEventListener('click', () => { mouseScheme = modernMouse() ? 'legacy' : 'modern'; try { localStorage.setItem('rh-mouse', mouseScheme); } catch (_) {} syncMenuChoices(); });
  $('edgeBtn').addEventListener('click', () => { edgeOn = !edgeOn; try { localStorage.setItem('rh-edge-scroll', edgeOn ? '1' : '0'); } catch (_) {} syncMenuChoices(); });
  $('panBtn').addEventListener('click', () => {
    const order = ['slow', 'normal', 'fast'];
    panPref = order[(order.indexOf(panPref) + 1) % 3];
    try { localStorage.setItem('rh-pan-speed', panPref); } catch (_) {}
    syncMenuChoices();
  });
  $('hudScaleBtn').addEventListener('click', () => {
    const order = ['auto', '100', '125', '150'];
    hudScale = order[(order.indexOf(hudScale) + 1) % order.length];
    try { localStorage.setItem('rh-hud-scale', hudScale); } catch (_) {}
    hudScaleApply(); syncMenuChoices();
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
  // Wide view (the PC wide view, above): on by default with HD on a computer; off gives the previous zoom range and start. At once.
  $('wideBtn').addEventListener('click', () => {
    wideView = !wideView;
    try { localStorage.setItem('rh-wide', wideView ? '1' : '0'); } catch (_) {}
    if (G) { if (wideView && cam.z <= zMinOld() + 1e-4) cam.z = wideStart(); clampCam(); }
    syncMenuChoices();
  });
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
    { const w = $('wideBtn'); w.hidden = $('wideStatus').hidden = isTouch || !HD.on;
      w.setAttribute('aria-pressed', String(wideView)); w.textContent = 'Wide view: ' + (wideView ? 'on (test)' : 'off');
      $('wideStatus').textContent = wideView ? 'The battlefield from farther out: starts 25% wider than before and zooms out to 35%. Zoom in as before.' : 'The previous view: the closer start and zoom-out limit.'; }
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
  // Let go of a slider and a sample plays, so the level can be judged (2026-12-17: effects, voices, attack alerts and the
  // interface each have their own).
  const VOL_SAMPLE = { sfxVol: () => Sound.play('rifle'), voiceVol: () => Sound.say('Unit ready', { pri: 1 }), alertVol: () => Sound.say('Base under attack', { pri: 3, alert: true }), uiVol: () => Sound.play('ready') };
  for (const id of ['musicVol', 'sfxVol', 'voiceVol', 'alertVol', 'uiVol']) {
    $(id).addEventListener('input', (e) => { Sound.init(); Sound.setVolume(id, e.target.value / 100); });
    if (VOL_SAMPLE[id]) $(id).addEventListener('change', () => VOL_SAMPLE[id]());
  }
  function syncMenuChoices() {
    for (const id of ['musicVol', 'sfxVol', 'voiceVol', 'alertVol', 'uiVol']) $(id).value = Math.round(Sound.settings[id] * 100);
    for (const b of ui.menu.querySelectorAll('[data-audio]')) b.setAttribute('aria-pressed', String(!!Sound.settings[b.dataset.audio]));
    $('trackName').textContent = '· ' + Sound.music.name;
    $('audioStatus').textContent = 'Sound: ' + Sound.status();
    syncFps(); syncHd(); syncStyle();
    $('panBtn').textContent = 'Scroll speed: ' + panPref[0].toUpperCase() + panPref.slice(1);
    $('aftermathBtn').textContent = 'Battlefield effects: ' + amLevel[0].toUpperCase() + amLevel.slice(1);
    $('saaLinesBtn').textContent = 'Assignment lines: ' + (saaLines ? 'on' : 'off'); $('saaLinesBtn').setAttribute('aria-pressed', String(saaLines));
    $('mouseBtn').textContent = 'Mouse: ' + (modernMouse() ? 'modern (right click orders)' : 'legacy (left click orders)'); $('mouseBtn').setAttribute('aria-pressed', String(modernMouse()));
    $('hudScaleBtn').hidden = $('hudScaleStatus').hidden = !HUD4; $('hudScaleBtn').textContent = hudScaleLabel(); $('hudScaleBtn').title = hudScaleTitle();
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
        if (watch === 'explore') startExplore(); else if (watch && (Account.owner || DIAG.on)) startWatch(); else startMission();   // (Watch: the owner, or the diagnostics build without signing in)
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
  // End battle → debrief (round 16, PRIVATE playtests only: shown when the address has ?pstart=, ?rack= or ?ptend=1): ends a
  // skirmish now, undecided (G.over.how 'pt', reported as quit), and opens the debrief with its Playtest record, so a playtest can
  // stop at any time without losing the record. Tap twice, as Quit mission.
  const PT_END = /[?&](pstart|rack|ptend)=/.test(location.search);
  let endPtArmed = null;
  const endPtBtn = $('endPtBtn');
  const disarmEndPt = () => { clearTimeout(endPtArmed); endPtArmed = null; endPtBtn.textContent = 'End battle → debrief'; };
  endPtBtn.addEventListener('click', () => {
    if (!endPtArmed) { endPtBtn.textContent = 'Tap again to end'; endPtArmed = setTimeout(disarmEndPt, 3000); return; }
    disarmEndPt();
    if (!G || G.over || !mission || Net.role) return;
    hideMenu();
    endBattle(otherAlly(G.me), 'pt');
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
    // (a battle that ends while the card is up, e.g. one stepped on by a test or won in its first moments: the card goes at once,
    // or it would stay over the debrief and take its taps; Phase 2.11, tools/sim/loading-end.js)
    if (G && G.over && loadEl && !loadEl.hidden) showLoading(false);
    if (!G || G.paused || G.over || G.editing) return false;
    if (!loadFor || loadFor.g !== G) loadFor = { g: G, since: now, done: false, at: now, slow: -1e9, nSlow: 0 };
    if (typeof GLR === 'object' && GLR) GLR.probe = !loadFor.done || now - loadFor.doneAt < 5000;   // (gl.js sync: where a freeze is)
    if (loadFor.done) return false;
    if (now - loadFor.at > 250 && !document.hidden) { loadFor.slow = now; loadFor.nSlow++; }
    loadFor.at = now;
    const rs = typeof GLR === 'object' && GLR && GLR.resident ? GLR.resident() : null;   // (gl.js stage 6: the whole ground, compressed)
    const t = now - loadFor.since, ready = SpriteSheets.ready() && G.ground && (rs === 'ready' || (rs !== 'building' && G.ground.missing === 0)) && (typeof cliffsReady !== 'function' || cliffsReady())
      && (typeof tpackV10Ready !== 'function' || tpackV10Ready()) && (typeof tpackV11BridgeReady !== 'function' || tpackV11BridgeReady()) && t > LOAD_MIN;   // (Copper Bluffs: its resource tiles and bridge too)
    const most = rs === 'building' ? RES_LOAD_MAX : LOAD_MAX;
    const hook = BattleBoot.hook;   // (loading in a lobby: its bar, not the card)
    const F = loadFor;
    if (F.finishing || ((ready || t > most) && now - loadFor.slow > SETTLE_MS) || t > (hook ? SETTLE_MAX_LOBBY : SETTLE_MAX)) {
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
      loadEl.hideT = setTimeout(() => { loadEl.hidden = true; }, 250);
      return;
    }
    if (on && loadEl.hidden) loadEl.querySelector('.load-bar i').style.width = '0%';
    loadEl.hidden = !on;
    if (on && frac !== undefined) { const pc = Math.round(frac * 100), b = loadEl.querySelector('.load-bar'); b.firstChild.style.width = pc + '%'; b.setAttribute('aria-valuenow', pc); }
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
      guard('sidebar', () => { const t0 = performance.now(); updateSidebar(1 / 60); const d = performance.now() - t0; hudCost.n++; hudCost.ms += d; if (d > hudCost.max) hudCost.max = d; });   // (hudCost: the HUD's script time, pc-hud-review.js cost)
      guard('radar', () => { const t0 = performance.now(); drawRadar(1 / 60); hudCost.radar = (hudCost.radar || 0) + performance.now() - t0; });
    }
    guard('chat', Chat.tick);
    guard('alerts', alertUi);
    if (!isTouch) guard('cursor', hoverCursor);
    if (FIX_UI) guard('selbar', placeSelbar);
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
  function guard(where, fn) { try { return fn(); } catch (e) { Report.oops(where, e); } }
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
  buildingMenuGround = true;
  try { startGame(); } finally { buildingMenuGround = false; }
  showMenu('start');
  requestAnimationFrame(loop);

  // Hook for automated tests.
  // viewSide(side): show and command the other side from here on (tests; the guest's view in PvP).
  const viewSide = (side) => {
    setViewer(side); endPlace();
    radarWas = null; cameoSig = { L: '', R: '', T: '', P: '' }; selSig = ''; lastCredits = null;
    ui.sidebar.dataset.faction = G.teams[side].faction;
    const b = G.entities.find((e) => e.team === side && e.type === 'cy') || buildingsOf(side)[0];
    if (b) centerOn(b.x, b.y);
  };
  // diag.js stress test: AI against AI on a map, a fixed seed, the menu closed.
  const diagStart = (map, seed, sides) => { Net.leave(); if (mission) Report.quit(); mapId = map; startGame(seed, sides || [{ faction: 'allies', ally: 0, ai: true, diff: 'normal' }, { faction: 'soviets', ally: 1, ai: true, diff: 'normal' }], true); G.seen = new Uint8Array(NCELLS).fill(1); Sound.newMatch(); hideMenu(); };
  window.__ps = { portraits: Portraits, set mapId(v) { mapId = v; }, get areaSaid() { return areaSaid; }, gestureType: () => (gesture ? gesture.type : null), aimArmed: () => aimArmed(), get mouseScheme() { return mouseScheme; }, get radarAim() { return radarAim; }, forceRes: (k) => { dprStep = k; layout(); }, radarBox: () => radarBox(), radarBS: () => radarBS(), radarPt: (x, y) => radarPt(x, y, radar.width, radar.height), w2s: (x, y) => { const [X, Y] = toView(x, y); return { x: (X - cam.x) * cam.z, y: (Y - cam.y) * cam.z }; }, get dpr() { return DPR; }, holdRes: (on) => { on = !!on; if (on === resHeld) return; autoT0 = 0; if (typeof GLR === 'object' && GLR) { if (on) { resLite = GLR.lite; GLR.lite = false; GLR.held = true; } else { GLR.held = false; GLR.lite = resLite; } } if (on) { resPrev = dprStep; resHeld = true; if (dprStep !== 0) { dprStep = 0; layout(); } } else { resHeld = false; if (dprStep !== resPrev) { dprStep = resPrev; layout(); } } }, get resHeld() { return resHeld; }, get field() { return { W, H }; }, zoom: { oldMin: () => zMinOld(), min: () => zMin(), start: () => wideStart(), wide: () => wideOn(), get pref() { return wideView; } }, centerOn: (x, y) => centerOn(x, y), setTab: (t) => setTab(t), stripTypes: (t, s) => stripTypes(t, s), get tab() { return tab; }, diagStart, autosave, continueMission, get mission() { return mission; }, get G() { return G; }, update, cam, startGame, resolveTap, get panPref() { return panPref; }, get edgeOn() { return edgeOn; }, edgeDir, gameRect, edgePtr, pix: PIX, cursorName: () => Object.keys(cursorCss).find((k) => cursorCss[k] === canvas.style.cursor) || '', bldBox, fieldRect, get fixMode() { return fixMode; }, viewSide, startProduction, placeStructure, aiFindSpot, canPlace, commandMove, commandHunt, commandGuard, commandStop, tap, layout, syncMenu: () => syncMenuChoices(), hudCost, radarNow: () => { radarT = 0; drawRadar(0); }, get hudScale() { return hudScale; }, hudScaleInfo, setHudScale: (v) => { hudScale = v; hudScaleApply(); }, fogCell: (i) => (fogVal ? fogVal[i] : -1) };   // (fogCell: the fog's darkness of one cell as drawn now, 0-255, read-only, for tools/sim/fog-r2-ui.js)   // (setHudScale: diag.js DiagHud, this session only)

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
    const hosted = /^https?:$/.test(location.protocol) && /(\.github\.io|\.pages\.dev|playredhorizon\.com$|^localhost|^127\.)/.test(location.hostname);
    const a = document.createElement('a');
    a.href = hosted ? new URL('community/', location.href).href : 'https://playredhorizon.com/community/';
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

  // (not in the single-file build, window.RH_BUILD: it ships neither sw.js nor src/version.js, so both were requests for missing files)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window && !window.RH_BUILD) {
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
