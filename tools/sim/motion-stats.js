// Summarises a tools/sim/motion.js recording: frame timing (gap, update, draw: median, p95, p99, worst), the steps per
// frame, and for the camera and the tracked unit how evenly their drawn screen positions move frame to frame against
// the unrounded ones (repeats: frames where it should have moved but was drawn where it was; err: drawn minus ideal step,
// device px). node tools/sim/motion-stats.js <rec.json> [timeline frames]
const [file, TL = '48'] = process.argv.slice(2);
const R = JSON.parse(require('fs').readFileSync(file, 'utf8'));
const pc = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1); };
const r1 = (v) => (v == null || !isFinite(v) ? null : +v.toFixed(2));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Drawn vs ideal per-frame motion of a point (screen device px). onlyMoving: frames whose ideal move was over 0.05 px.
function motion(rows, dk, rk) {
  const out = { frames: 0, repeats: 0, errRms: 0, errMax: 0, cvDrawn: 0, cvIdeal: 0, meanStep: 0 }, d = [], r = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    if (a[dk[0]] == null || b[dk[0]] == null) continue;
    const ideal = dist([b[rk[0]], b[rk[1]]], [a[rk[0]], a[rk[1]]]), drawn = dist([b[dk[0]], b[dk[1]]], [a[dk[0]], a[dk[1]]]);
    if (ideal < 0.05) continue;
    out.frames++; if (drawn === 0) out.repeats++;
    const e = drawn - ideal; out.errRms += e * e; out.errMax = Math.max(out.errMax, Math.abs(e));
    d.push(drawn); r.push(ideal);
  }
  if (!out.frames) return null;
  const cv = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length) / m; };
  out.errRms = r1(Math.sqrt(out.errRms / out.frames)); out.errMax = r1(out.errMax); out.repeatPct = r1(100 * out.repeats / out.frames); delete out.repeats;
  out.meanStep = r1(r.reduce((s, v) => s + v, 0) / r.length); out.cvDrawn = r1(cv(d)); out.cvIdeal = r1(cv(r));
  return out;
}
const tl = (rows, dk, n, from) => {
  const s = []; let started = false;
  for (let i = 1; i < rows.length && s.length < n; i++) {
    const a = rows[i - 1], b = rows[i]; if (a[dk[0]] == null || b[dk[0]] == null) continue;
    const v = dist([b[dk[0]], b[dk[1]]], [a[dk[0]], a[dk[1]]]);
    if (!started && i < from) continue; started = true; s.push(v.toFixed(1));
  }
  return s.join(' ');
};
console.log('env', JSON.stringify(R.env));
for (const [name, rows] of Object.entries(R.scenes)) {
  const rs = rows.slice(2);
  const gap = rs.map((r) => r.gap), upd = rs.map((r) => r.upd), drw = rs.map((r) => r.drw);
  const stat = (a) => ({ med: pc(a, 0.5), p95: pc(a, 0.95), p99: pc(a, 0.99), max: r1(Math.max(...a)) });
  const worst = rs.map((r, i) => [r.gap, i]).sort((x, y) => y[0] - x[0]).slice(0, 5).map(([g, i]) => `#${i}:${g.toFixed(0)}ms`);
  const placement = rs.some((r) => r.subpixel) ? 'subpixel sprite anchors' : `sprite grid ${r1(rs[0].z * rs[0].dpr / rs[0].rs)} device px`;
  console.log(`\n== ${name}: ${rs.length} frames, zoom ${rs[0].z}, DPR ${rs[0].dpr}, frame RS ${rs[0].rs} (${placement})`);
  console.log(' gap ms', JSON.stringify(stat(gap)), 'worst', worst.join(' '));
  console.log(' update ms', JSON.stringify(stat(upd)), ' draw ms', JSON.stringify(stat(drw)));
  console.log(' steps/frame pattern', rs.slice(20, 44).map((r) => r.steps).join(''));
  const cm = motion(rs, ['camX', 'camY'], ['camRawX', 'camRawY']);
  if (cm) console.log(' camera   ', JSON.stringify(cm));
  const um = motion(rs, ['uX', 'uY'], ['uRawX', 'uRawY']);
  if (um) console.log(' unit     ', JSON.stringify(um));
  // The unit against the ground (what the eye sees following it across still ground while the camera pans).
  const rel = rs.map((r) => ({ ...r, gX: r.uX == null ? null : r.uX - r.camX, gY: r.uY - r.camY, gRX: r.uRawX - r.camRawX, gRY: r.uRawY - r.camRawY }));
  const gm = motion(rel, ['gX', 'gY'], ['gRX', 'gRY']);
  if (gm && name !== 'pan') console.log(' unit/ground', JSON.stringify(gm));
  if (um) {
    const moving = rs.findIndex((r, i) => i > 0 && r.uRawX != null && Math.hypot(r.uRawX - rs[i - 1].uRawX, r.uRawY - rs[i - 1].uRawY) > 0.3);
    console.log(' unit drawn step timeline (px/frame):', tl(rs, ['uX', 'uY'], +TL, moving + 15));
    console.log(' unit ideal step timeline (px/frame):', tl(rs, ['uRawX', 'uRawY'], +TL, moving + 15));
    const faces = []; for (let i = 1; i < rs.length; i++) if (rs[i].face !== rs[i - 1].face) faces.push(i);
    if (faces.length) console.log(' facing changes at frames', faces.slice(0, 20).join(','), faces.length > 20 ? '...' : '');
  }
  if (cm && name === 'pan') {
    const mv = rs.findIndex((r, i) => i > 0 && r.camX !== rs[i - 1].camX);
    console.log(' camera drawn step timeline from the first key (px/frame):', tl(rs, ['camX', 'camY'], +TL, mv));
  }
}
if (R.errs && R.errs.length) console.log('page errors', R.errs.slice(0, 3));
