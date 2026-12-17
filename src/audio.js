'use strict';
// Sound effects, spoken announcements and an original industrial-metal soundtrack.
// Battle effects are recordings from src/sfx.js, the music is sequenced live from recorded
// instruments in src/music.js (both with synthesised fallbacks), and voice lines come from
// src/voices.js.

const Sound = (() => {
  // mix: play over the phone's own music (see mixSession). Volumes 0 to 1; 1 is the mix the game was balanced at.
  // (2026-12-17) voice: routine voices (announcements and units' replies); alerts: attack warnings, heard even with voice
  // off. sfxVol is now the battle's effects; voiceVol, alertVol and uiVol (clicks and chimes) have their own sliders, each
  // starting where the one Game sound slider was, so nothing changes loudness on the update.
  const settings = { music: true, sfx: true, voice: true, alerts: true, musicVol: 1, sfxVol: 1, mix: false };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('ps-audio') || '{}')); } catch (_) {}
  for (const k of ['voiceVol', 'alertVol', 'uiVol']) if (!(typeof settings[k] === 'number')) settings[k] = settings.sfxVol;
  // Slider position to gain: squared, so the lower half of the slider is not all loud.
  const volOf = (k) => { const v = Math.min(1, Math.max(0, +settings[k])); return v * v; };
  const musicLevel = () => settings.music ? 0.26 * volOf('musicVol') : 0;
  const sfxLevel = () => settings.sfx ? 0.85 * volOf('sfxVol') : 0;
  const uiLevel = () => 0.85 * volOf('uiVol');   // clicks, chimes, the credits ticking (UI_SOUNDS): their own bus since 2026-12-17
  const save = () => { try { localStorage.setItem('ps-audio', JSON.stringify(settings)); } catch (_) {} };

  let ctx = null, uiBus, recIn, master, sfxBus, farBus, musicBus, verb, verbIn, delayIn, noise, shaperHeavy, shaperSoft;
  const lastPlayed = new Map();
  // Live effect voices, each {pri, t, out, far}. A busy battle fills the budget; a more important
  // sound then takes over the least important (or oldest) voice instead of being dropped.
  const live = [];
  // Phones get a smaller budget: iPhone Safari crackles and skips when a big battle starts dozens
  // of sounds at once (its audio thread loses the race with the game creating audio nodes).
  const PHONE = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 1 || /iPhone|iPad|iPod|Android/.test(navigator.userAgent));
  // With the mixer (below) a sound creates no audio nodes at all, so phones get the full budget.
  const nearMax = () => mixer || !PHONE ? 28 : 14, farMax = () => mixer || !PHONE ? 10 : 5;
  // Fixed pan positions, each one panner made once, so a sound adds no panner of its own.
  const PANS = [-0.85, -0.5, -0.2, 0, 0.2, 0.5, 0.85];
  let panNear = null, panFar = null;
  function panBus(pan, far) {
    const list = far ? panFar : panNear;
    if (!list) return far ? farBus : sfxBus;
    let best = 0;
    for (let i = 1; i < PANS.length; i++) if (Math.abs(PANS[i] - pan) < Math.abs(PANS[best] - pan)) best = i;
    return list[best];
  }

  // Half a second of silence. Keeping a media element playing it puts iOS into "playback"
  // mode, so older iPhones do not mute Web Audio when the ring/silent switch is on silent.
  const SILENT = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA/+M4wAAAAAAAAAAAAEluZm8AAAAPAAAACQAAA2AAVVVVVVVVVVVVVVVqampqampqampqaoCAgICAgICAgICAlZWVlZWVlZWVlZWqqqqqqqqqqqqqqsDAwMDAwMDAwMDA1dXV1dXV1dXV1dXq6urq6urq6urq6v//////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCYAAAAAAAAANgUN8OnAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+MYxAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV/+MYxDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV/+MYxHYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV/+MYxLEAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV/+MYxMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV/+MYxMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxMQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
  let keepAlive = null;
  // "Play over my music" (settings.mix): an 'ambient' audio session and no silent media element, so the player's
  // own music app (Spotify, Apple Music...) keeps playing under the game. The cost: iOS then mutes game sounds
  // when the ring/silent switch is on silent. Off: 'playback', which plays through the switch but stops other audio.
  function mixSession() {
    try { if (navigator.audioSession) navigator.audioSession.type = settings.mix ? 'ambient' : 'playback'; } catch (_) {}
    if (settings.mix && keepAlive) keepAlive.pause();
  }

  // Called from every tap, click and key press. iOS only lets audio start inside the end of a
  // touch (or a click), and can suspend it again after calls, app switches or screen locks.
  function unlock() {
    init();
    if (!ctx) return;
    if (ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (_) {} }
    try {
      const b = ctx.createBufferSource();
      b.buffer = ctx.createBuffer(1, 1, 22050);
      b.connect(ctx.destination); b.start(0);
    } catch (_) {}
    if (settings.mix) return;   // no media element: it would stop the player's own music
    if (!keepAlive && typeof Audio !== 'undefined') {
      try {
        keepAlive = new Audio(SILENT);
        keepAlive.loop = true;
        keepAlive.setAttribute('playsinline', '');
        keepAlive.setAttribute('x-webkit-airplay', 'deny');
        const p = keepAlive.play();
        if (p && p.catch) p.catch(() => { keepAlive = null; });
      } catch (_) { keepAlive = null; }
    } else if (keepAlive && keepAlive.paused) keepAlive.play().catch(() => {});
  }
  function status() {
    if (!(window.AudioContext || window.webkitAudioContext)) return 'not supported by this browser';
    if (!ctx) return 'waiting for a tap';
    return ctx.state === 'running' ? 'on' : ctx.state + ' (tap the screen)';
  }

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // 'playback' lets iOS play game audio even with the ring/silent switch on silent; 'ambient' mixes with the player's music.
    mixSession();
    // Larger audio buffers: a little more latency, but no crackle when the phone is busy.
    try { ctx = new AC({ latencyHint: 'playback' }); } catch (_) { ctx = new AC(); }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    comp.connect(ctx.destination);
    master = gain(0.75, comp);
    sfxBus = gain(sfxLevel(), master);
    uiBus = gain(uiLevel(), master);
    // Distant battles share one muffled, roomy bus: the far-off rumble of fighting elsewhere.
    const farLp = ctx.createBiquadFilter(); farLp.type = 'lowpass'; farLp.frequency.value = 1700; farLp.Q.value = 0.4;
    farBus = gain(1, farLp); farLp.connect(sfxBus);
    if (ctx.createStereoPanner) {
      const make = (dest) => PANS.map((v) => { const pn = ctx.createStereoPanner(); pn.pan.value = v; pn.connect(dest); return pn; });
      panNear = make(sfxBus); panFar = make(farBus);
    }
    musicBus = gain(musicLevel(), master);
    // Recorded tracks go through a high-pass: phone speakers cannot play deep bass, and trying to makes them rattle and distort.
    recIn = ctx.createBiquadFilter(); recIn.type = 'highpass'; recIn.frequency.value = 130; recIn.Q.value = 0.6; recIn.connect(musicBus);
    // Room reverb from a generated impulse response.
    verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb.buffer = ir;
    verbIn = gain(1, verb);
    farBus.connect(gain(0.6, verbIn));
    verb.connect(gain(0.32, master));
    // Tempo-free echo for lead lines.
    const dl = ctx.createDelay(1); dl.delayTime.value = 0.33;
    const fb = gain(0.32, dl); dl.connect(fb);
    delayIn = gain(1, dl);
    dl.connect(gain(0.5, musicBus));
    // White noise source buffer.
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    shaperHeavy = curve(140); shaperSoft = curve(12);
    Music.start();
    startMixer();
    preload();
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { ctx.suspend(); if (keepAlive) keepAlive.pause(); }
    else { ctx.resume().catch(() => {}); if (keepAlive && !settings.mix) keepAlive.play().catch(() => {}); }
  });

  function gain(v, dest) { const g = ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
  function curve(k) {
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
    return c;
  }
  function shaper(c, dest) { const s = ctx.createWaveShaper(); s.curve = c; s.oversample = '2x'; if (dest) s.connect(dest); return s; }
  // Envelope helper: quick attack to `peak`, exponential decay to silence over `dec` seconds.
  function envelope(g, t, peak, att, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec);
  }
  function noiseHit(t, dur, filterType, f0, f1, q, peak, dest, att) {
    const src = ctx.createBufferSource(); src.buffer = noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); envelope(g, t, peak, att || 0.002, dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    return g;
  }
  function tone(t, type, f0, f1, dur, peak, dest, att) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); envelope(g, t, peak, att || 0.003, dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  // ---------------------------------------------------------------------------
  // Battlefield effects, voiced after the weapon/sound pairings of the 1996 classic
  // (rifle crack, twin tank shells, crunchy small and large "kaboom" impacts, hissing
  // missiles, double-pom AA, Tesla charge and zap). Every effect runs through a lo-fi
  // stage that mimics the gritty compressed 22 kHz samples of the era.
  // `vol` and `pan` come from the camera position.
  // ---------------------------------------------------------------------------
  let crushCurve = null;
  function lofiCurve() {
    // Soft saturation, then quantised to 7 bits: grit on loud sounds, like 90s samples.
    const n = 4096, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = Math.round(Math.tanh(x * 1.6) * 64) / 64; }
    return c;
  }
  // Random clicks and pops: the crackle of debris and burning in an explosion tail.
  function crackle(t, dur, count, peak, dest) {
    const src = ctx.createBufferSource(); src.buffer = noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(hp); hp.connect(g); g.connect(dest);
    const times = [];
    for (let i = 0; i < count; i++) times.push(Math.random() * dur);
    times.sort((a, b) => a - b);
    for (const dt of times) {
      const k = 1 - dt / dur;
      g.gain.setValueAtTime(peak * k * (0.3 + Math.random() * 0.7), t + dt);
      g.gain.setValueAtTime(0, t + dt + 0.003 + Math.random() * 0.006);
    }
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  // A crunchy explosion: sharp transient, distorted low-mid body, sub thump and crackle.
  function kaboom(t, o, s, size) {
    const dur = 0.35 + size * 0.75;
    const d = shaper(shaperSoft, o);
    noiseHit(t, 0.03, 'highpass', 1800, 1800, 0.7, 0.9, o);
    noiseHit(t, dur, 'lowpass', 2600 + size * 600, 220 - size * 80, 0.9, 1.0, d, 0.004);
    noiseHit(t, dur * 0.6, 'bandpass', 700, 260, 1.2, 0.7, d, 0.004);
    tone(t, 'sine', 110 - size * 30, 32, dur * 0.8, 0.95, d);
    crackle(t + 0.04, dur * 0.9, 12 + size * 40, 0.55, o);
    s.send(0.25 + size * 0.35);
  }
  const FX = {
    // gun11: a short, sharp rifle crack with a little metallic ring.
    rifle(t, o) {
      noiseHit(t, 0.05, 'bandpass', 2600, 1600, 0.8, 0.95, o);
      noiseHit(t, 0.08, 'lowpass', 1000, 280, 0.8, 0.65, o);
      tone(t, 'square', 2300, 1800, 0.025, 0.05, o);
    },
    // pillbox1 / gun13: heavier, lower machine-gun report.
    mg(t, o) {
      noiseHit(t, 0.06, 'bandpass', 1700, 1100, 0.8, 0.95, o);
      noiseHit(t, 0.08, 'lowpass', 750, 220, 0.8, 0.75, o);
      tone(t, 'sine', 160, 70, 0.06, 0.35, o);
    },
    pillbox(t, o) { FX.mg(t, o); },
    // The MG Team's heavy guns (used only when the recordings are missing): the M2 .50 cal a deep, slow thump,
    // the DShK 12.7 mm a little higher and harder.
    cal50(t, o) {
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.03, 'highpass', 1600, 1600, 0.7, 0.8, o);
      noiseHit(t, 0.16, 'lowpass', 900, 160, 0.8, 1.0, d, 0.002);
      tone(t, 'sine', 120, 42, 0.16, 0.9, d);
    },
    dshk(t, o) {
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.04, 'bandpass', 2100, 1200, 0.9, 0.95, o);
      noiseHit(t, 0.13, 'lowpass', 1100, 190, 0.8, 0.9, d, 0.002);
      tone(t, 'sine', 140, 50, 0.13, 0.8, d);
    },
    m16(t, o) { FX.rifle(t, o); },
    sniper(t, o) {   // the Sniper's rifle (used only when the recordings are missing): a sharp crack with a long tail
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.03, 'highpass', 2400, 2400, 0.9, 0.9, o);
      noiseHit(t, 0.35, 'lowpass', 1400, 200, 0.7, 0.8, d, 0.002);
      tone(t, 'sine', 150, 55, 0.2, 0.7, d);
    },
    throw(t, o) { noiseHit(t, 0.16, 'bandpass', 700, 2000, 1.4, 0.35, o, 0.05); tone(t + 0.02, 'triangle', 900, 1300, 0.04, 0.05, o); },
    // cannon1: crack, punchy mid boom, quick sub drop and a short ring of the barrel.
    cannon(t, o, s) {
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.025, 'highpass', 2800, 2800, 0.7, 1.0, o);
      noiseHit(t, 0.26, 'bandpass', 1100, 320, 0.7, 1.0, d, 0.003);
      tone(t, 'sine', 170, 55, 0.28, 0.9, d);
      const ring = ctx.createBiquadFilter(); ring.type = 'bandpass'; ring.frequency.value = 1250; ring.Q.value = 12; ring.connect(o);
      tone(t, 'sawtooth', 1250, 1190, 0.16, 0.08, ring);
      s.send(0.3);
    },
    // Heavy and Mammoth tanks fire both barrels together, a split hair apart.
    cannonHeavy(t, o, s) { FX.cannon(t, o, s); FX.cannon(t + 0.028, o, s); },
    cannonTwin(t, o, s) { FX.cannonHeavy(t, o, s); },   // synthesised stand-ins for the Heavy and Mammoth Tank guns
    cannonMammoth(t, o, s) { FX.cannonHeavy(t, o, s); FX.cannonHeavy(t + 0.25, o, s); },
    // The Light Tank's smaller gun: a sharper crack, a higher and shorter boom, little sub.
    cannonLight(t, o) {
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.02, 'highpass', 3600, 3600, 0.7, 1.0, o);
      noiseHit(t, 0.16, 'bandpass', 1600, 520, 0.7, 0.85, d, 0.002);
      tone(t, 'sine', 240, 90, 0.16, 0.6, d);
    },
    // turret1: the base defence gun, bigger and deeper than a tank's.
    turretGun(t, o, s) {
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.03, 'highpass', 2200, 2200, 0.7, 1.0, o);
      noiseHit(t, 0.4, 'lowpass', 1800, 200, 0.8, 1.0, d, 0.003);
      tone(t, 'sine', 140, 40, 0.38, 1.0, d);
      s.send(0.4);
    },
    // missile6 / missile7: ignition pop, then a hissing rush that falls away.
    rocket(t, o) {
      noiseHit(t, 0.05, 'lowpass', 900, 400, 0.8, 0.8, o);
      noiseHit(t, 0.6, 'bandpass', 4200, 1500, 1.1, 1.0, o, 0.012);
      noiseHit(t, 0.45, 'lowpass', 1300, 350, 0.7, 0.55, o, 0.02);
    },
    // RedEye: a soft ejection pop from the tube, then the motor lights a beat later and whistles upward.
    redeye(t, o) {
      noiseHit(t, 0.05, 'lowpass', 700, 300, 0.8, 0.7, o);
      tone(t, 'sine', 130, 60, 0.12, 0.5, o);
      noiseHit(t + 0.11, 0.6, 'bandpass', 1800, 6500, 1.6, 0.7, o, 0.03);
      tone(t + 0.11, 'sawtooth', 500, 2300, 0.5, 0.05, o);
    },
    // A torpedo leaving its tube: a hollow thump of compressed air, then the hiss and burble of it running under the water.
    torpedo(t, o) {
      tone(t, 'sine', 95, 50, 0.22, 0.7, o);
      noiseHit(t, 0.08, 'lowpass', 600, 250, 0.8, 0.7, o);
      noiseHit(t + 0.06, 0.9, 'bandpass', 1500, 700, 0.9, 0.35, o, 0.05);
      tone(t + 0.08, 'triangle', 240, 180, 0.7, 0.04, o);
    },
    // A depth charge rolled off the stern: a clunk of the rack, a small plop.
    depth(t, o) {
      noiseHit(t, 0.03, 'bandpass', 1800, 1200, 1.2, 0.5, o);
      tone(t, 'square', 210, 160, 0.05, 0.12, o);
      tone(t + 0.12, 'sine', 300, 120, 0.12, 0.35, o);
      noiseHit(t + 0.12, 0.25, 'bandpass', 2200, 900, 0.8, 0.3, o, 0.03);
    },
    // Wreckage into the water: a deep plunge, then a wash of spray falling back.
    splash(t, o, s) {
      tone(t, 'sine', 120, 45, 0.3, 0.7, o);
      noiseHit(t, 0.12, 'lowpass', 900, 300, 0.8, 0.8, o);
      noiseHit(t + 0.05, 0.9, 'bandpass', 2400, 900, 0.8, 0.6, o, 0.06);
      s.send(0.2);
    },
    missile(t, o) {
      noiseHit(t, 0.05, 'lowpass', 1000, 400, 0.8, 0.7, o);
      noiseHit(t, 0.75, 'bandpass', 5200, 1800, 1.2, 1.0, o, 0.01);
      noiseHit(t, 0.5, 'lowpass', 1500, 400, 0.7, 0.5, o, 0.02);
      tone(t, 'sine', 1400, 700, 0.4, 0.06, o);
    },
    // aacanon3: a quick double "pom-pom" of the anti-aircraft gun.
    flak(t, o) {
      for (const dt of [0, 0.075]) {
        noiseHit(t + dt, 0.02, 'highpass', 2500, 2500, 0.7, 0.7, o);
        noiseHit(t + dt, 0.13, 'lowpass', 1600, 300, 0.8, 1.0, o);
        tone(t + dt, 'sine', 150, 65, 0.11, 0.7, o);
      }
    },
    // tesla1: a rising charge whine, then a distorted electric crack and buzz.
    tesla(t, o, s) {
      const ch = ctx.createBiquadFilter(); ch.type = 'lowpass'; ch.frequency.value = 2500; ch.connect(o);
      const cg = ctx.createGain(); cg.gain.setValueAtTime(0.0001, t); cg.gain.exponentialRampToValueAtTime(0.35, t + 0.17); cg.gain.setValueAtTime(0.0001, t + 0.18);
      cg.connect(ch);
      const co = ctx.createOscillator(); co.type = 'sawtooth'; co.frequency.setValueAtTime(110, t); co.frequency.exponentialRampToValueAtTime(900, t + 0.18);
      co.connect(cg); co.start(t); co.stop(t + 0.2);
      const z = t + 0.18;
      const d = shaper(shaperHeavy, null);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 0.6;
      d.connect(bp);
      const g = ctx.createGain(); bp.connect(g); g.connect(o);
      g.gain.setValueAtTime(0.0001, z);
      for (let i = 0; i < 20; i++) g.gain.setValueAtTime((0.25 + Math.random() * 0.75) * (1 - i / 24), z + i * 0.017);
      g.gain.exponentialRampToValueAtTime(0.0001, z + 0.42);
      for (const [type, f] of [['square', 58], ['sawtooth', 117], ['square', 233]]) {
        const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = f * (0.96 + Math.random() * 0.08);
        osc.connect(d); osc.start(z); osc.stop(z + 0.45);
      }
      noiseHit(z, 0.04, 'highpass', 3000, 3000, 0.7, 1.0, o);
      crackle(z, 0.4, 40, 0.6, o);
      s.send(0.45);
    },
    // Flame tower: a throaty roar as the fireball is launched...
    flame(t, o, s) {
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.5, 'bandpass', 380, 900, 0.8, 1.0, d, 0.04);
      noiseHit(t, 0.35, 'highpass', 2500, 1500, 0.6, 0.35, o, 0.03);
      tone(t, 'sawtooth', 70, 110, 0.4, 0.15, d, 0.04);
      s.send(0.2);
    },
    // ...and a whoomp of fire with crackling when it lands.
    fireHit(t, o, s) {
      const d = shaper(shaperSoft, o);
      noiseHit(t, 0.6, 'lowpass', 1600, 300, 0.8, 1.0, d, 0.01);
      tone(t, 'sine', 90, 40, 0.35, 0.7, d);
      crackle(t + 0.05, 0.9, 45, 0.5, o);
      s.send(0.3);
    },
    // kaboom12: the short crunch of a tank shell landing.
    hitSmall(t, o, s) { kaboom(t, o, s, 0.12); },
    // kaboom25: rockets, missiles and grenades.
    hitMed(t, o, s) { kaboom(t, o, s, 0.4); },
    // kaboom15 / kaboom22: a vehicle or aircraft going up.
    explodeVeh(t, o, s) { kaboom(t, o, s, 0.75); crackle(t + 0.3, 0.8, 18, 0.35, o); },
    // Structures: a rolling chain of big crunches with debris.
    explodeBig(t, o, s) {
      for (let i = 0; i < 4; i++) kaboom(t + i * 0.2 + Math.random() * 0.07, o, s, i === 0 ? 1 : 0.6);
      noiseHit(t + 0.35, 1.4, 'bandpass', 2800, 700, 0.6, 0.2, o, 0.1);
    },
    die(t, o) { tone(t, 'sawtooth', 320, 140, 0.35, 0.12, o); },
    dieBlast(t, o) { tone(t, 'sawtooth', 380, 120, 0.5, 0.12, o); },
    dieFire(t, o) { tone(t, 'sawtooth', 420, 180, 0.8, 0.1, o); },
    // Fallbacks for the recorded construction clank and collapse.
    build(t, o) { noiseHit(t, 0.12, 'bandpass', 2200, 1600, 3, 0.4, o); tone(t, 'square', 330, 300, 0.08, 0.12, o); },
    // Thunder: a sharp crack, then a long low rumble that rolls a few times as it dies away.
    // The village church bell (world.js villageSounds): a struck bell's partials, the hum and the strike tone ringing on.
    bell(t, o) {
      const f = 392;
      for (const [k, v, d] of [[0.5, 0.35, 3.2], [1, 0.5, 2.6], [1.19, 0.3, 2.0], [1.5, 0.22, 1.6], [2, 0.25, 1.4], [2.51, 0.12, 0.9], [3.01, 0.1, 0.7]]) tone(t, 'sine', f * k, f * k, d, v, o, 0.004);
      noiseHit(t, 0.05, 'bandpass', 2400, 2000, 1.5, 0.15, o);
    },
    // Sparrows chirping in the square.
    chirp(t, o) {
      const n = 2 + ((Math.random() * 3) | 0), base = 3200 + Math.random() * 1400;
      for (let i = 0; i < n; i++) tone(t + i * (0.09 + Math.random() * 0.05), 'sine', base * (1.15 + Math.random() * 0.2), base * (0.8 + Math.random() * 0.1), 0.06, 0.25, o, 0.004);
    },
    thunder(t, o) {
      noiseHit(t, 0.3, 'bandpass', 2400, 500, 0.7, 0.55, o, 0.004);
      const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6;
      f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(90, t + 3.6);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(1, t + 0.12);
      for (const [dt, v] of [[0.5, 0.55], [0.9, 0.85], [1.5, 0.4], [2.0, 0.6], [2.8, 0.25]]) g.gain.linearRampToValueAtTime(v, t + dt);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.9);
      src.connect(f); f.connect(g); g.connect(o);
      src.start(t, Math.random()); src.stop(t + 4);
      tone(t + 0.05, 'sine', 55, 32, 2.2, 0.5, o, 0.08);
    },
    collapse(t, o) { noiseHit(t, 1.2, 'lowpass', 900, 150, 0.8, 0.7, o); noiseHit(t + 0.15, 0.6, 'bandpass', 1800, 900, 2, 0.25, o); },
    place(t, o) {
      tone(t, 'sine', 95, 45, 0.3, 0.7, o); noiseHit(t, 0.18, 'lowpass', 500, 200, 0.7, 0.5, o);
      tone(t + 0.12, 'square', 620, 610, 0.08, 0.07, o); tone(t + 0.18, 'square', 930, 920, 0.1, 0.06, o);
    },
    sell(t, o) { for (let i = 0; i < 3; i++) noiseHit(t + i * 0.05, 0.05, 'highpass', 5000, 5000, 0.7, 0.25, o); tone(t + 0.16, 'sine', 1560, 1560, 0.4, 0.15, o); tone(t + 0.16, 'sine', 2080, 2080, 0.4, 0.1, o); },
    click(t, o) { tone(t, 'square', 1250, 1150, 0.03, 0.14, o); },
    // Credits counter ticks: a bright tick as money comes in, a lower one as it is spent.
    cashUp(t, o) { tone(t, 'triangle', 2100, 2250, 0.03, 0.16, o, 0.001); noiseHit(t, 0.012, 'highpass', 6000, 6000, 0.7, 0.06, o); },
    cashDown(t, o) { tone(t, 'triangle', 1250, 1150, 0.03, 0.14, o, 0.001); noiseHit(t, 0.012, 'highpass', 5000, 5000, 0.7, 0.05, o); },
    ready(t, o) { tone(t, 'square', 880, 880, 0.06, 0.14, o); tone(t + 0.08, 'square', 1320, 1320, 0.08, 0.14, o); },
    denied(t, o) { tone(t, 'square', 220, 200, 0.18, 0.1, o); },
  };
  const THROTTLE = { die: 0.09, dieBlast: 0.12, dieFire: 0.2, build: 0.12, collapse: 0.3, cashUp: 0.07, cashDown: 0.07, rifle: 0.03, m16: 0.03, mg: 0.03, pillbox: 0.03, cal50: 0.04, dshk: 0.04, sniper: 0.05, cannon: 0.05, cannonLight: 0.05, cannonHeavy: 0.06, cannonTwin: 0.06, cannonMammoth: 0.06, turretGun: 0.06, hitSmall: 0.05, hitMed: 0.06, explodeVeh: 0.08, rocket: 0.05, redeye: 0.05, missile: 0.05, flak: 0.06, tesla: 0.1 };
  // How much each sound matters when the voices run out, and how long it occupies one.
  const PRIORITY = { thunder: 10, click: 9, ready: 9, denied: 9, sell: 9, place: 9, cashUp: 8, cashDown: 8, explodeBig: 10, collapse: 9, explodeVeh: 8, cannonHeavy: 7, cannonTwin: 7, cannonMammoth: 7, missile: 6, rocket: 6, redeye: 6, tesla: 6,
    cannon: 5, cannonLight: 5, turretGun: 5, hitMed: 5, flame: 5, fireHit: 5, throw: 4, flak: 4, cal50: 4, dshk: 4, mg: 3, pillbox: 3, hitSmall: 3, build: 2, die: 2, dieBlast: 3, dieFire: 3, rifle: 2, m16: 2, sniper: 3 };
  const HOLD = { thunder: 4, explodeBig: 1.6, collapse: 1.6, explodeVeh: 1.1, cannonHeavy: 0.9, cannonTwin: 0.9, cannonMammoth: 1.2, cannon: 0.6, cannonLight: 0.45, turretGun: 0.6, hitMed: 0.6, tesla: 0.8, flame: 0.9, fireHit: 0.8, missile: 0.9, rocket: 0.9, redeye: 0.9, build: 0.5, die: 0.5, dieBlast: 0.7, dieFire: 0.8, rifle: 0.3, m16: 0.3, mg: 0.22, pillbox: 0.22, cal50: 0.35, dshk: 0.3, sniper: 0.6, hitSmall: 0.3, flak: 0.5, throw: 0.5 };
  const UI_SOUNDS = new Set(['click', 'ready', 'denied', 'sell', 'place', 'cashUp', 'cashDown']);
  // Rough loudness of each effect so distant battles do not drown nearby ones.
  const LEVEL = { bell: 0.45, chirp: 0.22, rifle: 0.7, m16: 0.7, mg: 0.95, pillbox: 0.95, cal50: 1.0, dshk: 0.95, sniper: 0.9, throw: 0.8, cannon: 0.8, cannonLight: 0.38, cannonHeavy: 0.75, cannonTwin: 0.75, cannonMammoth: 0.75, turretGun: 0.85, rocket: 0.7, redeye: 0.65, missile: 0.7, flak: 0.75, tesla: 0.85,
    hitSmall: 0.7, hitMed: 0.8, explodeVeh: 0.9, explodeBig: 1.0, flame: 0.8, fireHit: 0.8, build: 0.55, collapse: 1.0, die: 0.7, dieBlast: 0.75, dieFire: 0.7 };

  // How far each sound carries: the quietest it gets however far away the fighting is.
  const CARRY = { bell: 0.035, chirp: 0.001, die: 0.04, dieBlast: 0.05, dieFire: 0.04, collapse: 0.26, build: 0.05, explodeBig: 0.3, explodeVeh: 0.24, cannon: 0.18, cannonLight: 0.15, cannonHeavy: 0.2, cannonTwin: 0.2, cannonMammoth: 0.22, turretGun: 0.18, hitMed: 0.18, tesla: 0.18,
    rocket: 0.14, redeye: 0.14, missile: 0.14, flak: 0.12, hitSmall: 0.12, mg: 0.12, pillbox: 0.12, cal50: 0.15, dshk: 0.15, sniper: 0.15, fireHit: 0.1, flame: 0.1, rifle: 0.09, m16: 0.09, throw: 0.06 };

  // dist: screens from the camera (1 = screen edge). Near and far sounds have separate voice
  // budgets, so a big fight on screen never silences one across the map, and vice versa.
  function play(name, vol, pan, dist) {
    if (ctx && UI_SOUNDS.has(name)) { playUi(name, vol); return; }
    if (!ctx || !settings.sfx || ctx.state !== 'running') return;
    if (vol === undefined) vol = 1;
    const far = dist > 1.6 && !UI_SOUNDS.has(name);
    if (far) vol = Math.max(vol, CARRY[name] || 0.06);
    const now = ctx.currentTime, key = far ? name + '~' : name;
    const last = lastPlayed.get(key) || 0;
    if (now - last < (THROTTLE[name] || 0.02) * 0.6 * (far ? 2 : 1)) return;
    const pri = PRIORITY[name] === undefined ? 5 : PRIORITY[name];
    let mine = 0; for (const x of live) if (x.far === far) mine++;
    if (mine >= (far ? farMax() : nearMax())) {
      let victim = null;
      for (const x of live) if (x.far === far && (!victim || x.pri < victim.pri || (x.pri === victim.pri && x.t < victim.t))) victim = x;
      if (!victim || victim.pri > pri || (victim.pri === pri && now - victim.t < 0.15)) return;
      try { victim.stop(); } catch (_) {}
      live.splice(live.indexOf(victim), 1);
    }
    lastPlayed.set(key, now);
    const v = vol * (LEVEL[name] || 1) * (0.9 + Math.random() * 0.2);
    const pn = Math.max(-1, Math.min(1, pan || 0));
    const hold = (entry) => { live.push(entry); setTimeout(() => { const i = live.indexOf(entry); if (i >= 0) live.splice(i, 1); }, (HOLD[name] || 0.7) * 1000); };
    const takes = takesFor(name);
    // Recordings go to the mixer when it is running: no nodes are made for the sound at all.
    if (takes && mixer) {
      const vid = ++mixVid, send = far ? 0 : (REVERB[name] || 0) * v;
      hold({ pri, t: now, far, stop: () => mixer.port.postMessage({ t: 'fade', vid }) });
      playTakes(takes, (buf, delay, rate, level) => mixPlay(vid, buf, delay, rate, v * level, pn, far, send * level));
      return;
    }
    // Synthesised sounds are rendered once into a recording, then mixed the same way.
    const synth = !takes && mixer && synthBufs(name);
    if (synth) {
      const r = synth[Math.floor(Math.random() * synth.length)], vid = ++mixVid;
      hold({ pri, t: now, far, stop: () => mixer.port.postMessage({ t: 'fade', vid }) });
      mixPlay(vid, r.buf, 0, UI_SOUNDS.has(name) ? 1 : 0.97 + Math.random() * 0.06, v, pn, far, far ? 0 : r.send * v);
      return;
    }
    const out = gain(v, null);
    out.connect(panBus(pn, far));
    const s = { send(amount) { if (!far) { const g = gain(amount * v, verbIn); out.connect(g); } } };
    hold({ pri, t: now, far, stop: () => { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, 0.012); } });
    if (takes) {   // recordings already carry their lo-fi treatment
      playTakes(takes, (buf, delay, rate, level) => {
        const src = ctx.createBufferSource(); src.buffer = buf;
        src.playbackRate.value = rate;
        if (level !== 1) src.connect(gain(level, out)); else src.connect(out);
        src.start(ctx.currentTime + delay);
      });
      if (REVERB[name]) s.send(REVERB[name]);
      return;
    }
    // Synthesised battle sounds go through the lo-fi stage before their volume is applied.
    let into = out;
    if (!UI_SOUNDS.has(name)) {
      if (!crushCurve) crushCurve = lofiCurve();
      const pre = gain(1, null), lo = shaper(crushCurve, null), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 9500; lp.Q.value = 0.5;
      pre.connect(lo); lo.connect(lp); lp.connect(out);
      into = pre;
    }
    FX[name](now + 0.005, into, s);
  }

  // The interface's sounds (UI_SOUNDS) on their own bus and slider (uiVol), whatever the Effects switch: plain nodes, a few
  // at most (no voice budget), the rendered take once it is ready.
  function playUi(name, vol) {
    if (ctx.state !== 'running' || !(settings.uiVol > 0)) return;
    const now = ctx.currentTime, last = lastPlayed.get(name) || 0;
    if (now - last < Math.max(0.05, (THROTTLE[name] || 0.02) * 0.6)) return;
    lastPlayed.set(name, now);
    const out = gain((vol === undefined ? 1 : vol) * (LEVEL[name] || 1), uiBus);
    const r = synthBufs(name);
    if (r && r.length) { const src = ctx.createBufferSource(); src.buffer = r[Math.floor(Math.random() * r.length)].buf; src.connect(out); src.start(); return; }
    FX[name](now + 0.005, out, { send() {} });
  }

  // Recorded effects (src/sfx.js). Each play picks a random take and nudges its pitch
  // so repeated shots never sound identical. Returns false when there is no recording.
  const RECORDED = typeof SFX_CLIPS !== 'undefined' ? SFX_CLIPS : {};
  const REVERB = { sniper: 0.4, cal50: 0.18, dshk: 0.15, build: 0.15, collapse: 0.45, cannon: 0.2, cannonLight: 0.12, cannonHeavy: 0.25, cannonTwin: 0.25, cannonMammoth: 0.25, turretGun: 0.3, hitMed: 0.3, explodeVeh: 0.4, explodeBig: 0.55, tesla: 0.3, fireHit: 0.2 };
  // Some effects layer several recordings: [clip, delay s, pitch, level, take]. With a take index the layer always plays
  // that recording of the clip (its place in scripts/make_sfx.py), otherwise a random one.
  const COMBO = {
    cannonHeavy: [['cannon', 0, 0.9, 1], ['cannon', 0.028, 0.86, 0.8]],   // both barrels at once
    // The Heavy Tank (each barrel; the second fires w.stagger later): the turret gun pitched down with explosion rumble under it.
    cannonTwin: [['turretGun', 0, 0.75, 1], ['explodeVeh', 0, 0.8, 0.35, 1]],
    // The Mammoth Tank: a big bang (rubberduck bang_03) pitched down with the cannon in it, the second barrel 0.25 s after the first.
    cannonMammoth: [['hitSmall', 0, 0.6, 1, 2], ['cannon', 0, 0.75, 0.6], ['hitSmall', 0.25, 0.6, 1, 2], ['cannon', 0.25, 0.75, 0.6]],
    cannonLight: [['flak', 0, 0.75, 1], ['cannon', 0, 1.5, 0.3]],   // the Light Tank: a smaller caliber, the flak bang pitched down with a light cannon thump under it
    // MG Team: the machine-gun report pitched well down with a short cannon thump under it. The M2 .50 cal deepest;
    // the DShK 12.7 mm a little higher, with the SKS crack on top for its harder bark.
    cal50: [['mg', 0, 0.62, 1], ['cannon', 0, 1.55, 0.5]],
    dshk: [['mg', 0, 0.72, 1], ['cannon', 0, 1.8, 0.4], ['rifle', 0, 0.8, 0.3]],
    sniper: [['rifle', 0, 0.7, 1], ['cannon', 0, 2.2, 0.35]],   // the Sniper: the rifle crack pitched down, a light thump under it
    explodeBig: [['explodeBig', 0, 1, 1], ['explodeVeh', 0.28, 0.9, 0.7], ['hitMed', 0.55, 0.85, 0.6]],
    fireHit: [['fireHit', 0.02, 1, 1], ['hitSmall', 0, 0.9, 0.7]],
  };
  function takesFor(name) {
    const t = COMBO[name] || [[name, 0, 1, 1]];
    return t.every((x) => RECORDED[x[0]]) ? t : null;
  }
  // Each take picks a random recording and nudges its pitch so repeated shots never sound identical.
  function playTakes(takes, start) {
    for (const [key, delay, rate, level, take] of takes) {
      const list = RECORDED[key], b64 = list[take !== undefined && list[take] ? take : Math.floor(Math.random() * list.length)];
      clipBuffer(b64, (buf) => start(buf, delay, rate * (0.94 + Math.random() * 0.12), level));
    }
  }

  // ---------------------------------------------------------------------------
  // The effects mixer: one AudioWorklet node that mixes every recorded battle sound itself.
  // Making and wiring nodes for each shot (dozens a second in a big battle) makes iPhone Safari
  // crackle and skip; through the mixer a sound is only a message. Its three outputs feed the
  // near bus, the far (muffled) bus and the reverb. Where AudioWorklet is missing or fails to
  // load, sounds use nodes as before (with a smaller budget on phones).
  // ---------------------------------------------------------------------------
  const MIX_CODE = `
class SfxMix extends AudioWorkletProcessor {
  constructor() {
    super(); this.clips = []; this.v = [];
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.t === 'clip') this.clips[m.id] = m.d;
      else if (m.t === 'play') { m.pos = 0; m.fade = 1; m.fd = 0; m.st = Math.round(m.at * sampleRate); this.v.push(m); }
      else if (m.t === 'fade') { for (const x of this.v) if (x.vid === m.vid) x.fd = 1 / (0.04 * sampleRate); }
    };
  }
  process(inputs, outs) {
    const n = outs[0][0].length;
    for (let k = this.v.length - 1; k >= 0; k--) {
      const x = this.v[k], d = this.clips[x.clip];
      if (!d) { this.v.splice(k, 1); continue; }
      let i = Math.max(0, x.st - currentFrame);
      if (i >= n) continue;
      const o = outs[x.o], L = o[0], R = o[1] || o[0], S = x.sg ? outs[2] : null;
      let done = false;
      for (; i < n; i++) {
        const p = x.pos | 0;
        if (p + 1 >= d.length || x.fade <= 0) { done = true; break; }
        const smp = (d[p] + (d[p + 1] - d[p]) * (x.pos - p)) * x.fade;
        L[i] += smp * x.gl; R[i] += smp * x.gr;
        if (S) { S[0][i] += smp * x.sg; if (S[1]) S[1][i] += smp * x.sg; }
        x.pos += x.rate;
        if (x.fd) x.fade -= x.fd;
      }
      if (done) this.v.splice(k, 1);
    }
    return true;
  }
}
registerProcessor('sfx-mix', SfxMix);
`;
  let mixer = null, mixVid = 0, mixClipId = 0;
  const mixClips = new Map();   // AudioBuffer -> id in the mixer
  function startMixer() {
    if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return;
    const make = () => {
      const node = new AudioWorkletNode(ctx, 'sfx-mix', { numberOfInputs: 0, numberOfOutputs: 3, outputChannelCount: [2, 2, 2] });
      node.connect(sfxBus, 0); node.connect(farBus, 1); node.connect(verbIn, 2);
      mixer = node;
    };
    const blob = () => { const u = URL.createObjectURL(new Blob([MIX_CODE], { type: 'application/javascript' })); return ctx.audioWorklet.addModule(u); };
    const data = () => ctx.audioWorklet.addModule('data:application/javascript,' + encodeURIComponent(MIX_CODE));
    try { blob().catch(data).then(make).catch(() => {}); } catch (_) { try { data().then(make).catch(() => {}); } catch (_) {} }
  }
  // Render a synthesised effect offline (two takes, as the noise differs each time). Until they are
  // ready the effect plays from nodes.
  const synthCache = {};
  function synthBufs(name) {
    const c = synthCache[name];
    if (c) return c.ready ? c.list : null;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const entry = synthCache[name] = { ready: false, list: [] };
    if (!OAC || !FX[name]) return null;
    const ui = UI_SOUNDS.has(name), len = ui ? 0.6 : name === 'thunder' ? 4.2 : name === 'bell' ? 3.4 : 1.6;
    let pending = 2;
    for (let k = 0; k < 2; k++) {
      let off;
      try { off = new OAC(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate); } catch (_) { return null; }
      const real = ctx;
      let send = 0;
      try {
        ctx = off;   // the FX helpers build on ctx; this is synchronous, so it is put back at once
        const outN = off.destination;
        let into = outN;
        if (!ui) {
          if (!crushCurve) crushCurve = lofiCurve();
          const pre = gain(1, null), lo = shaper(crushCurve, null), lp = off.createBiquadFilter();
          lp.type = 'lowpass'; lp.frequency.value = 9500; lp.Q.value = 0.5;
          pre.connect(lo); lo.connect(lp); lp.connect(outN);
          into = pre;
        }
        FX[name](0.002, into, { send(a) { send = a; } });
      } catch (_) { ctx = real; return null; }
      ctx = real;
      const done = (buf) => {
        const d = buf.getChannelData(0);
        let end = d.length;
        while (end > 1 && Math.abs(d[end - 1]) < 1e-4) end--;
        const b = ctx.createBuffer(1, Math.max(2, end), buf.sampleRate);
        b.getChannelData(0).set(d.subarray(0, Math.max(2, end)));
        entry.list.push({ buf: b, send });
        if (--pending === 0) entry.ready = true;
      };
      const pr = off.startRendering();
      if (pr && pr.then) pr.then(done).catch(() => {}); else off.oncomplete = (e) => done(e.renderedBuffer);
    }
    return null;
  }
  function mixPlay(vid, buf, delay, rate, level, pan, far, send) {
    let id = mixClips.get(buf);
    if (id === undefined) {
      // Mono copy (the effects are mono; a stereo take is folded down).
      const d = new Float32Array(buf.getChannelData(0));
      if (buf.numberOfChannels > 1) { const r = buf.getChannelData(1); for (let i = 0; i < d.length; i++) d[i] = (d[i] + r[i]) / 2; }
      id = mixClipId++; mixClips.set(buf, id);
      mixer.port.postMessage({ t: 'clip', id, d });
    }
    const a = (pan + 1) * Math.PI / 4;   // equal power, like a StereoPannerNode
    mixer.port.postMessage({ t: 'play', vid, clip: id, at: ctx.currentTime + delay, rate, gl: level * Math.cos(a), gr: level * Math.sin(a), o: far ? 1 : 0, sg: send });
  }

  // ---------------------------------------------------------------------------
  // Voice: pre-rendered neural-voice clips (src/voices.js). EVA cuts off her own previous
  // line, and the music dips while she speaks. Lines without a clip stay silent.
  // ---------------------------------------------------------------------------
  const decoded = new Map();
  // One voice channel (2026-12-17): never two lines at once and no queue. A line has a priority (0 a unit's
  // acknowledgement or "Training", 1 a routine announcement, 2 a warning such as Forces under attack or Unit lost, 3 Base
  // under attack and the end of the battle). While a line is speaking, a higher one cuts it off at once (a short fade); an
  // equal one replaces a routine line (as before: the newer news) but never a warning; a lower one is dropped, not kept
  // for later. A line whose clip is still being decoded is dropped if it would start more than STALE s late.
  // alert: an attack warning, on the Alerts volume and heard even with routine voices (the Voice switch) off.
  const STALE = 0.8;
  let cur = null, lastAck = 0;   // cur: { src, g, pri, end }
  function clipBuffer(b64, cb) {
    if (decoded.has(b64)) { cb(decoded.get(b64)); return; }
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    try {
      ctx.decodeAudioData(bytes.buffer, (buf) => { decoded.set(b64, buf); cb(buf); }, () => {});
    } catch (_) {}
  }
  const speaking = () => !!cur && ctx && ctx.currentTime < cur.end;
  function stopCur() {
    if (!cur) return;
    const c = cur; cur = null;
    try { c.g.gain.setTargetAtTime(0, ctx.currentTime, 0.015); c.src.stop(ctx.currentTime + 0.06); } catch (_) {}
  }
  // May a line of priority pri start now? (Stops the line speaking when the new one wins.)
  function claim(pri) {
    if (!speaking()) return true;
    if (pri > cur.pri || (pri === cur.pri && pri === 1)) { stopCur(); return true; }
    return false;
  }
  function playClip(b64, vol, pri, alert) {
    if (!ctx || ctx.state !== 'running') return false;
    if (alert ? !settings.alerts : !settings.voice) return false;
    if (!claim(pri)) return false;
    const asked = ctx.currentTime;
    clipBuffer(b64, (buf) => {
      if (ctx.currentTime - asked > STALE) return;   // decoded too late: the news is old
      if (!claim(pri)) return;
      const src = ctx.createBufferSource(); src.buffer = buf;
      const g = gain(vol * volOf(alert ? 'alertVol' : 'voiceVol'), master); src.connect(g);
      const now = ctx.currentTime;
      cur = { src, g, pri, end: now + buf.duration };
      src.onended = () => { if (cur && cur.src === src) cur = null; };
      if (pri > 0) {   // the music dips under an announcement
        musicBus.gain.cancelScheduledValues(now);
        musicBus.gain.setTargetAtTime(musicLevel() * 0.52, now, 0.05);
        musicBus.gain.setTargetAtTime(musicLevel(), now + buf.duration, 0.3);
      }
      src.start();
    });
    return true;
  }
  const clips = typeof VOICE_CLIPS !== 'undefined' ? VOICE_CLIPS : {};
  // Warm up the most frequent lines so the first announcement is not delayed by decoding.
  // Spread out (a few clips at a time, in the background): all at once it ran inside the first tap (Skirmish) and held
  // the menu up for a long moment on iPhones and iPads. The soundtrack's instruments only when there is a soundtrack.
  function preload() {
    const todo = [];
    for (const k of ['eva:base under attack', 'eva:forces under attack', 'eva:building', 'eva:construction complete', 'eva:unit ready', 'eva:ore truck under attack', 'eva:unit lost']) if (clips[k]) todo.push(clips[k]);
    for (const list of Object.values(RECORDED)) for (const b64 of list) todo.push(b64);
    let i = 0;
    const step = () => {
      const t0 = performance.now();
      while (i < todo.length && performance.now() - t0 < 4) clipBuffer(todo[i++], () => {});
      if (i < todo.length) setTimeout(step, 50);
      else if (SONGS.length) loadMusic();
    };
    setTimeout(step, 300);
  }
  // o: { pri, alert } (see playClip; default a routine line). True if the line starts (or is being decoded to start).
  function say(msg, o) {
    const b64 = clips['eva:' + msg.toLowerCase().replace(/[.!]$/, '')];
    return b64 ? playClip(b64, 1.0, o && o.pri != null ? o.pri : 1, !!(o && o.alert)) : false;
  }
  function ack(kind) {
    if (!ctx) return;
    const now = performance.now(), list = clips['ack:' + kind] || clips['ack:inf'];
    if (!list || now - lastAck < 1500 || speaking()) return;   // (never over an announcement, nor over the last reply)
    lastAck = now;
    playClip(list[Math.floor(Math.random() * list.length)], 0.8, 0, false);
  }

  // ---------------------------------------------------------------------------
  // Music: a step sequencer playing original tracks in a 90s industrial-metal style.
  // ---------------------------------------------------------------------------
  // Recorded instruments (src/music.js) are decoded up front so every note lands on the beat.
  // Until a clip is ready, or if music.js is missing, its instrument falls back to synthesis.
  const MBUF = {};
  function loadMusic() {
    if (typeof MUSIC_CLIPS === 'undefined') return;
    for (const [key, list] of Object.entries(MUSIC_CLIPS)) {
      list.forEach((b64, i) => clipBuffer(b64, (buf) => { (MBUF[key] || (MBUF[key] = []))[i] = { buf, at: leadIn(buf) }; }));
    }
  }
  // MP3 decoders add a little silence in front; skip it so hits are tight.
  function leadIn(buf) {
    const d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.03) return Math.max(0, i / buf.sampleRate - 0.002);
    return 0;
  }
  // Play clip `i` (random when omitted) of `key` at time t. o: vol, rate, dur + rel (cut with a
  // fade), lp (low-pass Hz), pan. Returns the output gain for effect sends, or null.
  function samp(key, t, o) {
    const list = MBUF[key];
    if (!list) return null;
    const pick = list[o.i != null ? o.i : Math.floor(Math.random() * list.length)];
    if (!pick) return null;
    const src = ctx.createBufferSource(); src.buffer = pick.buf;
    if (o.rate) src.playbackRate.value = o.rate;
    const g = ctx.createGain(); g.gain.value = o.vol;
    let node = src;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = 0.8; src.connect(f); node = f; }
    node.connect(g);
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); p.connect(musicBus); }
    else g.connect(musicBus);
    src.start(t, pick.at);
    if (o.dur) {
      const rel = o.rel || 0.06;
      g.gain.setValueAtTime(o.vol, t + o.dur);
      g.gain.linearRampToValueAtTime(0, t + o.dur + rel);
      src.stop(t + o.dur + rel + 0.02);
    }
    return g;
  }
  // Pitched clips: the take recorded nearest the note, re-pitched the rest of the way.
  function note(key, t, midi, o) {
    const roots = typeof MUSIC_ROOTS !== 'undefined' && MUSIC_ROOTS[key];
    if (!roots) return null;
    let i = 0;
    for (let j = 1; j < roots.length; j++) if (Math.abs(roots[j] - midi) < Math.abs(roots[i] - midi)) i = j;
    return samp(key, t, Object.assign({ i, rate: Math.pow(2, (midi - roots[i]) / 12) }, o));
  }
  const send = (g, amount, dest) => { if (g) g.connect(gain(amount, dest)); return g; };

  const INST = {
    kick(t) {
      if (samp('kick', t, { vol: 0.95 })) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
      envelope(g, t, 0.9, 0.002, 0.32); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.4);
      noiseHit(t, 0.02, 'highpass', 3000, 3000, 0.7, 0.25, musicBus);
    },
    snare(t, v) {
      v = v || 1;
      if (send(samp(v < 1 ? 'ghost' : 'snare', t, { vol: v < 1 ? 0.45 : 0.7 }), 0.35, verbIn)) return;
      const g = noiseHit(t, v < 1 ? 0.1 : 0.22, 'bandpass', 1900, 1500, 0.7, 0.55 * v, musicBus);
      const s = gain(0.6, verbIn); g.connect(s);
      tone(t, 'triangle', 200, 160, 0.1, 0.35 * v, musicBus);
    },
    // Marching boots: a dull stamp with a gravelly scuff.
    boots(t) {
      if (samp('boots', t, { vol: 0.75 })) return;
      noiseHit(t, 0.12, 'lowpass', 380, 160, 1, 0.75, musicBus);
      tone(t, 'sine', 90, 55, 0.09, 0.4, musicBus);
      noiseHit(t + 0.01, 0.06, 'bandpass', 2500, 1800, 1, 0.12, musicBus);
    },
    // A gang shout ("Hup!"): buzzy voices through vowel formants.
    shout(t) {
      if (send(samp('shout', t, { vol: 0.5 }), 0.6, verbIn)) return;
      const out = gain(0.55, musicBus); out.connect(gain(0.7, verbIn));
      const forms = [[650, 1.2, 1], [1080, 1.5, 0.6], [2500, 3, 0.25]];
      const bus = gain(1, null);
      for (const [f, q, v] of forms) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q * 4; bus.connect(bp); bp.connect(gain(v, out)); }
      for (let i = 0; i < 4; i++) {
        const tt = t + i * 0.012, f0 = 120 + i * 17;
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0 * 1.25, tt); o.frequency.exponentialRampToValueAtTime(f0, tt + 0.15);
        const g = ctx.createGain(); envelope(g, tt, 0.5, 0.012, 0.2);
        o.connect(g); g.connect(bus); o.start(tt); o.stop(tt + 0.3);
      }
      const n = noiseHit(t, 0.08, 'highpass', 3000, 3000, 0.7, 0.25, bus);
      void n;
    },
    hat(t, open) {
      if (samp(open ? 'ohat' : 'hat', t, { vol: open ? 0.2 : 0.22, dur: open ? 0.3 : 0, rel: 0.15 })) return;
      noiseHit(t, open ? 0.22 : 0.035, 'highpass', 7500, 7500, 0.7, open ? 0.12 : 0.1, musicBus); },
    crash(t) {
      if (send(samp('crash', t, { vol: 0.32 }), 0.3, verbIn)) return;
      const g = noiseHit(t, 1.4, 'highpass', 4500, 3500, 0.5, 0.16, musicBus, 0.005); const s = gain(0.4, verbIn); g.connect(s); },
    tom(t, f, i) {
      if (send(samp('tom', t, { i, vol: 0.6 }), 0.25, verbIn)) return;
      tone(t, 'sine', f * 1.6, f, 0.3, 0.55, musicBus); },
    timp(t) {
      if (send(samp('timp', t, { vol: 0.7 }), 0.4, verbIn)) return;
      tone(t, 'sine', 90, 70, 1.2, 0.6, musicBus);
    },
    anvil(t) {
      if (send(samp('anvil', t, { vol: 0.32 }), 0.7, verbIn)) return;
      const out = gain(0.18, musicBus), s = gain(0.9, verbIn); out.connect(s);
      for (const f of [420, 583, 911, 1307]) tone(t, 'square', f, f * 0.99, 0.7, 0.25, out);
      noiseHit(t, 0.08, 'bandpass', 2500, 2500, 1, 0.5, out);
    },
    guitar(t, midi, dur, mute) {
      // Two recorded takes panned left and right, like double-tracked rhythm guitars.
      const o = mute ? { vol: 0.42, dur: Math.min(dur, 0.12), rel: 0.03, lp: 1300 } : { vol: 0.3, dur, rel: 0.08 };
      if (note('gtr1', t, midi, Object.assign({ pan: -0.55 }, o)) && note('gtr2', t + 0.004, midi, Object.assign({ pan: 0.55 }, o))) return;
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const d = shaper(shaperHeavy, null);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = mute ? 900 : 3400; lp.Q.value = 0.9;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 650; pk.gain.value = -5; pk.Q.value = 1;
      const g = ctx.createGain();
      d.connect(lp); lp.connect(pk); pk.connect(g); g.connect(musicBus);
      const len = mute ? Math.min(dur, 0.1) : dur;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(mute ? 0.2 : 0.17, t + 0.004);
      g.gain.setValueAtTime(mute ? 0.2 : 0.15, t + len * 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.06);
      for (const [mult, det] of [[1, -7], [1, 7], [1.5, 0], [2, 3]]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * mult; o.detune.value = det;
        const og = gain(mult === 2 ? 0.5 : 1, d); o.connect(og); o.start(t); o.stop(t + len + 0.1);
      }
    },
    bass(t, midi, dur) {
      if (note('bass', t, midi, { vol: 0.55, dur, rel: 0.05 })) return;
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
      lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(220, t + Math.min(dur, 0.3));
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + 0.005);
      g.gain.setValueAtTime(0.28, t + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
      lp.connect(g); g.connect(musicBus);
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp);
      const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = f / 2; const sg = gain(0.6, g); sub.connect(sg);
      o.start(t); o.stop(t + dur + 0.1); sub.start(t); sub.stop(t + dur + 0.1);
    },
    lead(t, midi, dur) {
      const lg = note('lead', t, midi, { vol: 0.34, dur, rel: 0.15 });
      if (lg) { send(lg, 0.45, delayIn); send(lg, 0.35, verbIn); return; }
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13, t + 0.02);
      g.gain.setValueAtTime(0.11, t + dur * 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
      lp.connect(g); g.connect(musicBus); g.connect(gain(0.6, delayIn)); g.connect(gain(0.3, verbIn));
      const vib = ctx.createOscillator(); vib.frequency.value = 5.5; const vg = gain(0, null);
      vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + Math.min(0.3, dur));
      vib.connect(vg);
      for (const [type, det] of [['square', -5], ['sawtooth', 6]]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; vg.connect(o.detune);
        o.connect(lp); o.start(t); o.stop(t + dur + 0.2);
      }
      vib.start(t); vib.stop(t + dur + 0.2);
    },
    stab(t, midi, dur) {
      if (send(note('stab', t, midi, { vol: 0.34, dur: Math.max(0.3, dur), rel: 0.25 }), 0.45, verbIn)) return;
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1;
      lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.25);
      const g = ctx.createGain(); envelope(g, t, 0.12, 0.01, Math.max(0.25, dur));
      lp.connect(g); g.connect(musicBus); g.connect(gain(0.4, verbIn));
      for (const iv of [0, 3, 7, 12]) {
        for (const det of [-8, 8]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * Math.pow(2, iv / 12); o.detune.value = det;
          o.connect(lp); o.start(t); o.stop(t + dur + 0.3);
        }
      }
    },
    pad(t, midi, dur) {
      if (send(note('pad', t, midi, { vol: 0.26, dur, rel: 0.8 }), 0.6, verbIn)) return;
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.5);
      g.gain.setValueAtTime(0.05, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.8);
      lp.connect(g); g.connect(musicBus); g.connect(gain(0.8, verbIn));
      for (const iv of [0, 7, 12, 15]) for (const det of [-10, 10]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * Math.pow(2, iv / 12); o.detune.value = det;
        o.connect(lp); o.start(t); o.stop(t + dur + 1);
      }
    },
  };

  // Patterns are 16 steps per bar. Drums: x = hit, o = open hat / accent. Melodic tokens:
  // a semitone offset from the song key, '-' to hold, '.' to rest, 'm' suffix for palm-muted.
  const E = 40; // E2
  // The soundtrack was removed on 2026-11-25 (owner's call); add tracks here as { name, rec: '<file>' } with music/<file>.mp3.
  const SONGS = [];
  for (const song of SONGS) for (const part of Object.values(song.parts)) {
    for (const key of ['gtr', 'bass', 'lead', 'stab', 'pad']) {
      if (part[key]) part[key] = part[key].split('|').map((bar) => bar.trim().split(/\s+/));
    }
  }

  const Music = {
    song: 0, part: 0, bar: 0, step: 0, next: 0, timer: null, started: false,
    get name() { return SONGS.length ? SONGS[this.song].name : ''; },
    start() {
      if (this.started || !ctx || !SONGS.length) return;   // no soundtrack: stay silent
      this.started = true;
      this.song = this.nextSong();   // a random track to begin with
      this.next = ctx.currentTime + 0.15;
      this.timer = setInterval(() => this.tick(), 40);
    },
    // The tracks play in a shuffled order: every track once, then a fresh shuffle (never starting with
    // the track that just played), so players do not hear the same few songs every time.
    deck: [], last: -1,
    nextSong() {
      if (!this.deck.length) {
        const d = SONGS.map((_, i) => i);
        for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
        if (d.length > 1 && d[d.length - 1] === this.last) [d[0], d[d.length - 1]] = [d[d.length - 1], d[0]];   // the deck is dealt from the end
        this.deck = d;
      }
      return (this.last = this.deck.pop());
    },
    skip() {
      if (!SONGS.length) return;
      this.stopRec();
      this.song = this.nextSong(); this.part = 0; this.bar = 0; this.step = 0;
      if (ctx) this.next = ctx.currentTime + 0.3;
    },
    // A new match: reshuffle and open with a random track (not the one that was playing).
    newMatch() {
      if (!ctx || !this.started) return;
      this.deck = [];
      this.skip();
    },
    // Each recorded track is decoded once, in the background, when it is first wanted.
    recBufs: {}, recLoading: {}, recSrc: null,
    loadRec(id) {
      if (this.recBufs[id] || this.recLoading[id]) return;
      this.recLoading[id] = Date.now();
      // Fetched from music/<id>.mp3 (the service worker keeps a copy for offline play) and decoded on
      // demand, not kept after it plays: three minutes of stereo is about 60 MB of memory.
      fetch('music/' + id + '.mp3').then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then((ab) => ctx.decodeAudioData(ab, (buf) => { if (SONGS[this.song].rec === id) this.recBufs[id] = buf; }, () => this.recFailed(id)))
        .catch(() => this.recFailed(id));
    },
    recFailed(id) { if (SONGS[this.song].rec === id && !this.recBufs[id]) this.skip(); },   // not available: move on
    stopRec() {
      if (!this.recSrc) return;
      const s = this.recSrc; this.recSrc = null; s.onended = null;
      try { s.stop(); } catch (_) {}
      this.recBufs = {}; this.recLoading = {};
    },
    tickRec(id) {
      if (this.recSrc) return;
      const buf = this.recBufs[id];
      if (!buf) { if (!this.recLoading[id] || Date.now() - this.recLoading[id] > 45000) this.skip(); return; }   // too slow: move on
      const src = ctx.createBufferSource();
      src.buffer = buf; src.connect(recIn);
      src.onended = () => { if (this.recSrc === src) this.skip(); };
      this.recSrc = src;
      src.start(ctx.currentTime + 0.1);
    },
    tick() {
      if (!ctx || ctx.state !== 'running') return;
      const rec = SONGS[this.song].rec;
      if (rec) { this.loadRec(rec); return this.tickRec(rec); }
      // Schedule well ahead so a busy frame never makes the music skip.
      if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.02;
      while (this.next < ctx.currentTime + 0.3) {
        if (settings.music) this.playStep(this.next);
        this.advance();
      }
    },
    advance() {
      const song = SONGS[this.song];
      const part = song.parts[song.order[this.part]];
      this.next += 60 / song.bpm / 4;
      if (++this.step >= 16) {
        this.step = 0;
        if (++this.bar >= part.bars) {
          this.bar = 0;
          if (++this.part >= song.order.length) { this.part = 0; this.song = this.nextSong(); }
        }
      }
    },
    playStep(t) {
      const song = SONGS[this.song], part = song.parts[song.order[this.part]];
      const st = this.step, bar = this.bar, stepDur = 60 / song.bpm / 4;
      const lastBar = bar === part.bars - 1;
      const hit = (pat, every) => pat && (!every || bar % every === 0) && pat[st] !== '.' ? pat[st] : null;
      // Drum fill on the last bar of a part.
      if (lastBar && st >= 12 && (part.fill || part.k)) {
        INST.tom(t, [180, 150, 120, 95][st - 12], st - 12);
        if (st === 12) INST.snare(t);
      } else {
        if (hit(part.k)) INST.kick(t);
        const sn = hit(part.s); if (sn) INST.snare(t, sn === 'g' ? 0.35 : 1);
        if (hit(part.boots)) INST.boots(t);
        const h = hit(part.h); if (h) INST.hat(t, h === 'o');
      }
      if (hit(part.crash, part.crashEvery || 1) && bar % (part.crashEvery || 1) === 0) INST.crash(t);
      if (hit(part.anvil, part.every)) INST.anvil(t);
      if (hit(part.timp, part.every)) INST.timp(t);
      if (hit(part.shout) && (!part.shoutEvery || (bar + 1) % part.shoutEvery === 0)) INST.shout(t);
      const mel = (pat, inst, base) => {
        if (!pat) return;
        const barPat = pat[bar % pat.length], tok = barPat[st];
        if (!tok || tok === '.' || tok === '-') return;
        let holds = 0;
        for (let i = st + 1; i < barPat.length && barPat[i] === '-'; i++) holds++;
        const mute = tok.endsWith('m');
        inst(t, base + parseInt(tok, 10), (holds + 1) * stepDur, mute);
      };
      mel(part.gtr, INST.guitar, song.key);
      mel(part.bass, INST.bass, song.key - 12);
      mel(part.lead, INST.lead, song.key);
      mel(part.stab, INST.stab, song.key);
      mel(part.pad, INST.pad, song.key + 12);
    },
  };

  // Volume sliders: 'musicVol' the soundtrack, 'sfxVol' the battle's effects, 'voiceVol' routine voices, 'alertVol' attack
  // warnings, 'uiVol' the interface (voices take their level as each line starts).
  function setVolume(key, v) {
    settings[key] = Math.min(1, Math.max(0, v));
    save();
    if (!ctx) return;
    if (key === 'musicVol') musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.05);
    if (key === 'sfxVol') sfxBus.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.05);
    if (key === 'uiVol') uiBus.gain.setTargetAtTime(uiLevel(), ctx.currentTime, 0.05);
  }

  function setOption(key, on) {
    settings[key] = on;
    save();
    if (key === 'mix') { mixSession(); if (!on) unlock(); return; }
    if (!ctx) return;
    if (key === 'music') musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.1);
    if (key === 'sfx') sfxBus.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.05);
    if ((key === 'voice' || key === 'alerts') && !on && cur) stopCur();
  }

  // Every effect voice still ringing stops (a replay paused or moved to another moment: replay.js hushAll).
  function hush() { for (const x of live.splice(0)) { try { x.stop(); } catch (_) {} } }
  return { init: unlock, unlock, status, play, say, ack, get speaking() { return speaking() ? cur.pri : -1; }, hush, settings, setOption, setVolume, music: Music, newMatch: () => Music.newMatch(), get debug() { return { ctx, master, mixer: !!mixer, musicClips: Object.values(MBUF).reduce((n, l) => n + l.filter(Boolean).length, 0) }; } };
})();
