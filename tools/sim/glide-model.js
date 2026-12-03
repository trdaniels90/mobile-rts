// Online glide, modelled (diagnostics): how an online guest draws other units between the server's 10 Hz snapshots, with the
// current ease (net.js guestStep, k = 1 - exp(-14 dt)) against the steady glide (?glide=lin, straight to each snapshot over
// 120 ms) and two candidates not in the game: lin120+hold (the glide carried on at the last speed for up to 60 ms when the
// next snapshot is late) and buf100/buf150 (a play clock 100/150 ms behind the newest snapshot, drawn between the two
// snapshots around it). The maths is copied from net.js, not called. The battle is the real simulation (server/headless.js,
// Bridge, no computer players, 30 steps a second); snapshots are taken every 0.1 s of game time as the server does, sent over
// a modelled network (in order, as over a WebSocket) and drawn at 60 Hz with the same maths as net.js.
// Scenes: a straight drive, a 90 degree turn, a U-turn, a halt mid-drive and a start from rest. Networks: perfect (100 ms
// apart), jitter (40-100 ms latency), late (as jitter, plus one snapshot in eight held 180 ms, so it and the next arrive
// together) and loss (one in ten never arrives).
// node tools/sim/glide-model.js <repo> [hz=60]
const vm = require('vm');
const [root, HZ = '60'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const FR = 1 / +HZ;
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

// The truth: a tank's place and heading every sim step, and the snapshots (every 3 steps).
function scene(name) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('allies', 'normal', 7, 0, false, 'bridge'); for (const t of G.teams) t.isAI = false; G.me = 0;
    let sx = 0, sy = 0;   // open ground: a strip 16 cells long and 7 high (for the turns) with nothing in the way
    for (let y = CELL * 10; y < WORLD - CELL * 10 && !sx; y += CELL) for (let x = CELL * 6; x < WORLD - CELL * 22 && !sx; x += CELL) {
      let ok = true; for (let i = -2; i <= 16 && ok; i++) for (let j = -1; j <= 7 && ok; j++) ok = passableAt(x + i * CELL + CELL / 2, y + j * CELL + CELL / 2) && !G.bld[cellOfPos(x + i * CELL + CELL / 2, y + j * CELL + CELL / 2)];
      if (ok) { sx = x + CELL / 2; sy = y + CELL / 2; }
    }
    globalThis.__u = addUnit('mtank', G.teams[0], sx, sy); __u.face = 0; 0`);
  const steps = [], STEP = 1 / 30;
  const order = (s) => run(s + '; 0');
  order(name === 'start' ? '0' : 'commandMove([__u], __u.x + CELL * 14, __u.y)');
  for (let i = 0; i < 6 / STEP; i++) {
    const t = i * STEP;
    if (name === 'turn90' && Math.abs(t - 1.5) < 1e-6) order('commandMove([__u], __u.x, __u.y + CELL * 6)');
    if (name === 'uturn' && Math.abs(t - 1.5) < 1e-6) order('commandMove([__u], __u.x - CELL * 6, __u.y)');
    if (name === 'halt' && Math.abs(t - 1.8) < 1e-6) order('commandMove([__u], __u.x, __u.y)');
    if (name === 'start' && Math.abs(t - 1.0) < 1e-6) order('commandMove([__u], __u.x + CELL * 8, __u.y)');
    ctx.get('update')(STEP);
    const [x, y, face] = run('[__u.x, __u.y, __u.face]');
    steps.push({ t: t + STEP, x, y, face });
  }
  return steps;
}
function truthAt(steps, t) {   // linear between steps (what Smooth draws locally)
  if (t <= steps[0].t) return steps[0];
  for (let i = 1; i < steps.length; i++) if (steps[i].t >= t) { const a = steps[i - 1], b = steps[i], f = (t - a.t) / (b.t - a.t); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, face: a.face + angDiff(b.face, a.face) * f }; }
  return steps[steps.length - 1];
}
// Arrival times of the snapshots (sent every 0.1 s), in order.
function network(kind, n, seed) {
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out = []; let last = 0;
  for (let i = 0; i < n; i++) {
    const sent = (i + 1) * 0.1;
    if (kind === 'loss' && rnd() < 0.1) { out.push(null); continue; }
    let lat = kind === 'perfect' ? 0.07 : 0.04 + rnd() * 0.06;
    if (kind === 'late' && i % 8 === 5) lat += 0.18;
    last = Math.max(last, sent + lat); out.push(last);
  }
  return out;
}
// The guest's drawing, as net.js: applySnapshot sets G.t = s.t and the targets; guestStep moves toward them each frame.
function draw(steps, arrive, mode) {
  const snaps = arrive.map((a, i) => (a === null ? null : { at: a, ...truthAt(steps, (i + 1) * 0.1), st: (i + 1) * 0.1 })).filter(Boolean);
  const GL = mode.lin || 0, HOLD = mode.hold || 0;
  const s0 = steps[0]; const x = { x: s0.x, y: s0.y, face: s0.face, to: null, from: null, tg: 0, v: null };
  let gt = 0, si = 0; const rows = [];
  const BUF = mode.buf || 0, got = []; let rt = null;   // buffered: a play clock BUF behind the newest snapshot, drawn between the two snapshots around it
  for (let now = 0.2; now < steps[steps.length - 1].t - 0.05; now += FR) {
    if (BUF) {
      while (si < snaps.length && snaps[si].at <= now) got.push(snaps[si++]);
      if (got.length) {
        const newest = got[got.length - 1].st;
        if (rt === null || Math.abs(newest - BUF - rt) > 0.5) rt = newest - BUF; else { rt += FR; const err = newest - BUF - rt; rt += Math.max(-0.5, Math.min(0.5, err * 2)) * FR; }   // (at most half speed off, so the clock never runs backwards)
        let i = got.length - 1; while (i > 0 && got[i - 1].st > rt) i--;
        const b = got[i], a = got[Math.max(0, i - 1)], f = b.st > a.st ? Math.max(0, Math.min(1, (rt - a.st) / (b.st - a.st))) : 1;
        x.x = a.x + (b.x - a.x) * f; x.y = a.y + (b.y - a.y) * f; x.face = a.face + angDiff(b.face, a.face) * f;
      }
      const tr = truthAt(steps, now); rows.push({ now, x: x.x, y: x.y, face: x.face, tx: tr.x, ty: tr.y, tf: tr.face });
      continue;
    }
    while (si < snaps.length && snaps[si].at <= now) {
      const s = snaps[si++]; gt = s.st;
      if (GL && x.to) {
        if (HOLD) { const dt = s.st - (x.to.st || 0); x.v = dt > 0 ? { x: (s.x - x.to.x) / dt, y: (s.y - x.to.y) / dt } : null; }
        x.from = { x: x.x, y: x.y, face: x.face }; x.tg = gt;
      }
      x.to = { x: s.x, y: s.y, face: s.face, st: s.st };
    }
    gt += FR;
    if (x.to) {
      const k = 1 - Math.exp(-FR * 14);
      if (GL && x.from) {
        const e = gt - x.tg, lf = Math.min(1, e / GL);
        x.x = x.from.x + (x.to.x - x.from.x) * lf; x.y = x.from.y + (x.to.y - x.from.y) * lf; x.face = x.from.face + angDiff(x.to.face, x.from.face) * lf;
        if (HOLD && e > GL && x.v) { const over = Math.min(e - GL, HOLD); x.x += x.v.x * over; x.y += x.v.y * over; }
      } else { x.x += (x.to.x - x.x) * k; x.y += (x.to.y - x.y) * k; x.face += angDiff(x.to.face, x.face) * k; }
    }
    const tr = truthAt(steps, now);
    rows.push({ now, x: x.x, y: x.y, face: x.face, tx: tr.x, ty: tr.y, tf: tr.face });
  }
  return rows;
}
const pct = (a, p) => { const s = a.slice().sort((m, n) => m - n); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
function measure(steps, rows, name) {
  const vmax = Math.max(...steps.slice(1).map((s, i) => Math.hypot(s.x - steps[i].x, s.y - steps[i].y) / (s.t - steps[i].t)));
  const sp = [], tsp = [], stall = [0, 0], lag = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i], p = rows[i - 1], v = Math.hypot(r.x - p.x, r.y - p.y) / FR, tv = Math.hypot(r.tx - p.tx, r.ty - p.ty) / FR;
    if (tv > vmax * 0.9) { sp.push(v); tsp.push(tv); stall[1]++; if (v < tv * 0.25) stall[0]++; lag.push(Math.hypot(r.tx - r.x, r.ty - r.y) / tv); }
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  const m = mean(sp), cv = Math.sqrt(mean(sp.map((v) => (v - m) ** 2))) / (m || 1);
  // Path error: how far the drawn place is from anywhere on the true track (corner cutting, overshoot).
  let off = 0; for (const r of rows) { let d = 1e9; for (let i = 1; i < steps.length; i++) { const a = steps[i - 1], b = steps[i], L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9; const f = Math.max(0, Math.min(1, ((r.x - a.x) * (b.x - a.x) + (r.y - a.y) * (b.y - a.y)) / (L * L))); d = Math.min(d, Math.hypot(r.x - a.x - (b.x - a.x) * f, r.y - a.y - (b.y - a.y) * f)); } off = Math.max(off, d); }
  // Response: start (first true move to first drawn move, 1 px) and stop (true at rest to drawn within 0.5 px of rest and still).
  const st0 = steps[0], tMove = (steps.find((s) => Math.hypot(s.x - st0.x, s.y - st0.y) > 1) || {}).t;
  const dMove = (rows.find((r) => Math.hypot(r.x - st0.x, r.y - st0.y) > 1) || {}).now;
  let tRest = null; for (let i = steps.length - 1; i > 0; i--) if (Math.hypot(steps[i].x - steps[i - 1].x, steps[i].y - steps[i - 1].y) > 0.01) { tRest = steps[i].t; break; }
  const fin = steps[steps.length - 1]; let dRest = null;
  for (let i = rows.length - 1; i > 0; i--) { const r = rows[i]; if (Math.hypot(r.x - fin.x, r.y - fin.y) > 0.5 || Math.hypot(r.x - rows[i - 1].x, r.y - rows[i - 1].y) > 0.05) { dRest = rows[i].now + FR; break; } }
  let face = 0; for (const r of rows) face = Math.max(face, Math.abs(angDiff(r.face, r.tf)));
  return { cv, slow: pct(sp.map((v, i) => v / tsp[i]), 0.05), fast: pct(sp.map((v, i) => v / tsp[i]), 0.95), stall: stall[0] / Math.max(1, stall[1]), lag: mean(lag) * 1000, off,
    start: tMove && dMove ? (dMove - tMove) * 1000 : null, stop: tRest !== null && dRest !== null && tRest < fin.t - 0.3 ? (dRest - tRest) * 1000 : null, face: face * 180 / Math.PI };
}
const MODES = { ease: {}, lin120: { lin: 0.12 }, 'lin120+hold': { lin: 0.12, hold: 0.06 }, buf100: { buf: 0.1 }, buf150: { buf: 0.15 } };
const SCENES = ['straight', 'turn90', 'uturn', 'halt', 'start'], NETS = ['perfect', 'jitter', 'late', 'loss'];
const f = (v, d = 0) => (v === null || v === undefined ? '  -' : v.toFixed(d));
console.log(`Online glide model at ${HZ} Hz (world px; one cell = 24). speed CV and 5%/95% of drawn/true speed while driving, stall = frames drawn under a quarter of the true speed, lag behind the truth, off = worst distance from the true track, start/stop = ms from the truth to what is drawn, face = worst heading error.`);
for (const sc of SCENES) {
  const steps = scene(sc);
  for (const net of NETS) {
    const arr = network(net, Math.ceil(steps[steps.length - 1].t / 0.1), 99);
    for (const [mn, mode] of Object.entries(MODES)) {
      const m = measure(steps, draw(steps, arr, mode), sc);
      console.log(`${sc.padEnd(8)} ${net.padEnd(7)} ${mn.padEnd(12)} cv ${f(m.cv, 2)}  speed ${f(m.slow, 2)}-${f(m.fast, 2)}x  stall ${f(m.stall * 100)}%  lag ${f(m.lag)} ms  off ${f(m.off, 1)} px  start ${f(m.start)}  stop ${f(m.stop)}  face ${f(m.face)} deg`);
    }
  }
}
