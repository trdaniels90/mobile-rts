// General Rank ability icons (2026-12-08, round 3, PRIVATE): original illustrations drawn in code for each choice in rank.js GEN_TREE,
// in the HUD's own look: a dark gunmetal plate with a bevel, a faint faction glow, and a motif painted in lit metal and gold with dark
// outlines. Nothing is taken from any other game; the shapes are drawn here from simple paths. genIconURL(id, faction) returns a PNG
// data URL (96 x 96 drawn at 2x, cached), used by the General Rank panel (ui.js) for its tiles and its detail area.
const GENICON_CACHE = new Map();
const GENICON_ACCENT = { allies: '#5b7fb0', soviets: '#b3352b', rebels: '#4e8580' };
function genIconURL(id, faction) {
  const key = id + '|' + faction;
  if (GENICON_CACHE.has(key)) return GENICON_CACHE.get(key);
  if (typeof document === 'undefined') return '';
  const S = 2, c = document.createElement('canvas');
  c.width = c.height = 96 * S;
  const g = c.getContext('2d');
  g.scale(S, S);
  genIconPaint(g, id, GENICON_ACCENT[faction] || '#5b7fb0');
  const url = c.toDataURL('image/png');
  GENICON_CACHE.set(key, url);
  return url;
}
function genIconPaint(g, id, acc) {
  // The plate.
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  let gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#3a3d40'); gr.addColorStop(0.5, '#25282a'); gr.addColorStop(1, '#151718');
  rr(1, 1, 94, 94, 7); g.fillStyle = gr; g.fill();
  gr = g.createRadialGradient(48, 70, 4, 48, 62, 52); gr.addColorStop(0, acc + 'aa'); gr.addColorStop(1, acc + '00');
  g.fillStyle = gr; g.fill();
  g.save(); rr(1, 1, 94, 94, 7); g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.035)'; g.lineWidth = 1;
  for (let i = -96; i < 96; i += 6) { g.beginPath(); g.moveTo(i, 96); g.lineTo(i + 96, 0); g.stroke(); }
  g.restore();
  rr(1.5, 1.5, 93, 93, 7); g.strokeStyle = '#000'; g.lineWidth = 3; g.stroke();
  rr(3, 3, 90, 90, 6); g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1; g.stroke();
  // Paint helpers: a lit metal fill, an outline, gold, fire.
  const metal = (y0, y1, a = '#d9dcd6', b = '#6f7470') => { const m = g.createLinearGradient(0, y0, 0, y1); m.addColorStop(0, a); m.addColorStop(1, b); return m; };
  const ink = (w = 2.2) => { g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = '#08090a'; g.lineWidth = w; g.stroke(); };
  const fillInk = (f, w) => { g.fillStyle = f; g.fill(); ink(w); };
  const gold = () => metal(0, 96, '#ffe7a0', '#b07d1c');
  const path = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
  const fire = (x, y, r) => {
    const f = g.createRadialGradient(x, y, 1, x, y, r); f.addColorStop(0, '#fff6c8'); f.addColorStop(0.35, '#ffb02e'); f.addColorStop(0.75, '#d2401c'); f.addColorStop(1, 'rgba(120,20,10,0)');
    g.fillStyle = f; g.beginPath();
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, rr2 = r * (i % 2 ? 0.62 : 1); g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2 * 0.85); }
    g.closePath(); g.fill();
  };
  const chevrons = (x, y, n) => {   // a veteran's stripes
    for (let i = 0; i < n; i++) { const yy = y + i * 7; path([[x - 11, yy], [x, yy - 7], [x + 11, yy], [x + 11, yy + 4], [x, yy - 3], [x - 11, yy + 4]]); fillInk(gold(), 1.6); }
  };
  const plane = (x, y, s, a, kind) => {   // a top view: 'jet' (swept), 'bomber' (straight, four engines), 'prop' (transport), 'spy' (long wings)
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
    const body = metal(-20, 20);
    if (kind === 'jet') {
      path([[0, -22], [4, -10], [4, -2], [20, 8], [20, 12], [4, 8], [3, 16], [9, 21], [9, 23], [0, 21], [-9, 23], [-9, 21], [-3, 16], [-4, 8], [-20, 12], [-20, 8], [-4, -2], [-4, -10]]);
    } else if (kind === 'bomber') {
      path([[0, -22], [3, -14], [3, -6], [24, -2], [24, 3], [3, 4], [2, 15], [10, 19], [10, 22], [0, 20], [-10, 22], [-10, 19], [-2, 15], [-3, 4], [-24, 3], [-24, -2], [-3, -6], [-3, -14]]);
    } else if (kind === 'spy') {
      path([[0, -20], [2, -8], [26, -3], [26, 0], [2, 2], [2, 14], [8, 18], [8, 20], [0, 19], [-8, 20], [-8, 18], [-2, 14], [-2, 2], [-26, 0], [-26, -3], [-2, -8]]);
    } else {
      path([[0, -20], [4, -12], [4, -5], [22, -3], [22, 2], [4, 3], [3, 13], [9, 17], [9, 19], [0, 18], [-9, 19], [-9, 17], [-3, 13], [-4, 3], [-22, 2], [-22, -3], [-4, -5], [-4, -12]]);
    }
    g.fillStyle = body; g.fill(); g.lineJoin = 'round'; g.strokeStyle = '#08090a'; g.lineWidth = 2.2 / s; g.stroke();
    g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 14); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1 / s; g.stroke();
    if (kind === 'bomber') for (const ex of [-15, -8, 8, 15]) { circle(ex, -1, 2.2); g.fillStyle = '#2a2d2f'; g.fill(); }
    g.restore();
  };
  const tank = (x, y, s, gun = 1) => {   // a side view
    g.save(); g.translate(x, y); g.scale(s, s);
    path([[-24, 4], [24, 4], [20, 12], [-20, 12]]); fillInk(metal(4, 12, '#4c5146', '#23261f'));
    for (let i = -16; i <= 16; i += 8) { circle(i, 8, 3); g.fillStyle = '#9aa092'; g.fill(); ink(1.2); }
    path([[-22, 4], [-18, -4], [18, -4], [22, 4]]); fillInk(metal(-4, 4, '#c9cdbd', '#6d7363'));
    path([[-10, -4], [-8, -12], [8, -12], [12, -4]]); fillInk(metal(-12, -4, '#dde0d2', '#7c8272'));
    g.beginPath(); g.rect(10, -10, 22 * gun, 3.4); fillInk(metal(-10, -6, '#e4e6dc', '#7c8272'), 1.8);
    g.restore();
  };
  const soldier = (x, y, s) => {   // standing with a rifle
    g.save(); g.translate(x, y); g.scale(s, s);
    circle(0, -22, 6); fillInk(metal(-28, -16, '#e8cfa8', '#9a7a52'));
    path([[-8, -24], [-7, -30], [7, -30], [9, -24]]); fillInk(metal(-30, -24, '#9aa888', '#4a5638'));   // helmet
    path([[-8, -15], [8, -15], [10, 6], [-10, 6]]); fillInk(metal(-15, 6, '#a6b294', '#4e5a3e'));
    path([[-8, 6], [-2, 6], [-3, 26], [-9, 26]]); fillInk(metal(6, 26, '#7d8a66', '#3a432c'));
    path([[2, 6], [8, 6], [9, 26], [3, 26]]); fillInk(metal(6, 26, '#7d8a66', '#3a432c'));
    g.beginPath(); g.moveTo(-14, -2); g.lineTo(20, -14); g.strokeStyle = '#08090a'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#8c6b44'; g.lineWidth = 2.6; g.stroke();
    g.restore();
  };
  const truck = (x, y, s) => {   // a pickup with a gun on the bed
    g.save(); g.translate(x, y); g.scale(s, s);
    path([[-24, 2], [-24, -6], [-4, -6], [2, -14], [14, -14], [20, -4], [24, -2], [24, 6], [-24, 6]]); fillInk(metal(-14, 6, '#cbbf98', '#6f6446'));
    path([[4, -12], [12, -12], [16, -5], [4, -5]]); g.fillStyle = '#9ec3d0'; g.fill(); ink(1.4);
    for (const wx of [-14, 14]) { circle(wx, 7, 6); fillInk('#2a2c2d', 2); circle(wx, 7, 2.4); g.fillStyle = '#9a9c94'; g.fill(); }
    g.beginPath(); g.moveTo(-16, -6); g.lineTo(-16, -14); g.lineTo(-2, -18); g.strokeStyle = '#08090a'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#c9ccc2'; g.lineWidth = 2; g.stroke();
    g.restore();
  };
  const shell = (x, y, s, a = Math.PI / 2) => {   // an artillery shell falling
    g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2); g.scale(s, s);
    path([[-4, -10], [4, -10], [4, 6], [0, 13], [-4, 6]]); fillInk(metal(-10, 13, '#f2e0a2', '#9a7228'), 1.8);
    g.beginPath(); g.rect(-4, -10, 8, 3); g.fillStyle = '#6f5420'; g.fill();
    g.beginPath(); g.moveTo(0, -12); g.lineTo(0, -26); g.strokeStyle = 'rgba(255,240,200,0.45)'; g.lineWidth = 2; g.stroke();
    g.restore();
  };
  const wrench = (x, y, s, a) => {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
    path([[-3, -16], [3, -16], [3, 14], [-3, 14]]); fillInk(metal(-16, 14), 1.8);
    g.beginPath(); g.arc(0, -20, 8, 0.35 * Math.PI, 2.65 * Math.PI); g.lineTo(-3, -24); g.lineTo(3, -24); g.closePath(); fillInk(metal(-28, -12), 1.8);
    g.beginPath(); g.rect(-3, -27, 6, 7); g.fillStyle = '#25282a'; g.fill();
    circle(0, 18, 6); fillInk(metal(12, 24), 1.8); circle(0, 18, 2.5); g.fillStyle = '#25282a'; g.fill();
    g.restore();
  };
  const gear = (x, y, r) => {
    g.beginPath();
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, rr2 = i % 2 ? r : r * 1.25; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    g.closePath(); fillInk(metal(y - r, y + r, '#b9bcb4', '#55594f'), 1.8);
    circle(x, y, r * 0.45); g.fillStyle = '#1b1d1e'; g.fill(); ink(1.4);
  };
  const arch = (x, y, w, h) => {   // a tunnel mouth in the ground
    g.beginPath(); g.ellipse(x, y + 2, w * 0.75, h * 0.28, 0, 0, Math.PI * 2); g.fillStyle = '#5c4a30'; g.fill();
    g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h * 0.4); g.arc(x, y - h * 0.4, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y); g.closePath();
    fillInk(metal(y - h, y, '#a58c62', '#5a4428'));
    g.beginPath(); g.moveTo(x - w / 2 + 6, y); g.lineTo(x - w / 2 + 6, y - h * 0.4); g.arc(x, y - h * 0.4, w / 2 - 6, Math.PI, 0); g.lineTo(x + w / 2 - 6, y); g.closePath();
    g.fillStyle = '#070808'; g.fill();
  };
  const arrow = (x0, y0, x1, y1, col) => {
    const a = Math.atan2(y1 - y0, x1 - x0);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - Math.cos(a) * 8, y1 - Math.sin(a) * 8);
    g.strokeStyle = '#08090a'; g.lineWidth = 7; g.stroke(); g.strokeStyle = col; g.lineWidth = 3.6; g.stroke();
    path([[x1, y1], [x1 - Math.cos(a - 0.5) * 13, y1 - Math.sin(a - 0.5) * 13], [x1 - Math.cos(a + 0.5) * 13, y1 - Math.sin(a + 0.5) * 13]]); fillInk(col, 2);
  };
  const ring = (x, y, r, col, dash) => { circle(x, y, r); if (dash) g.setLineDash(dash); g.strokeStyle = '#08090a'; g.lineWidth = 4.5; g.stroke(); g.strokeStyle = col; g.lineWidth = 2.2; g.stroke(); g.setLineDash([]); };
  const coin = (x, y, r) => { g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2); fillInk(gold(), 1.6); g.beginPath(); g.ellipse(x, y - 1, r * 0.6, r * 0.24, 0, 0, Math.PI * 2); g.strokeStyle = 'rgba(120,80,10,0.8)'; g.lineWidth = 1; g.stroke(); };
  const smoke = (x, y, r, a = 0.85) => { for (const [dx, dy, k] of [[0, 0, 1], [-r * 0.8, r * 0.25, 0.75], [r * 0.85, r * 0.3, 0.7], [r * 0.2, -r * 0.55, 0.7]]) { circle(x + dx, y + dy, r * k); g.fillStyle = `rgba(196,200,190,${a})`; g.fill(); } };
  switch (id) {
    // Allies
    case 'recon': case 'observers': {   // a spy plane over radar sweeps
      for (const r of [16, 28, 40]) { g.beginPath(); g.arc(48, 76, r, Math.PI * 1.15, Math.PI * 1.85); g.strokeStyle = 'rgba(140,220,150,0.55)'; g.lineWidth = 2; g.stroke(); }
      plane(48, 40, 1.15, 0, 'spy');
      if (id === 'observers') { circle(70, 66, 11); fillInk(metal(55, 77, '#2c3134', '#0d0f10'), 2); g.beginPath(); g.moveTo(62, 66); g.lineTo(78, 66); g.moveTo(70, 58); g.lineTo(70, 74); g.strokeStyle = '#8fe09a'; g.lineWidth = 1.6; g.stroke(); circle(70, 66, 5); g.strokeStyle = '#8fe09a'; g.stroke(); }
      break;
    }
    case 'lightarmor': tank(46, 56, 1.15); chevrons(72, 22, 2); break;
    case 'para': case 'airborne': {   // a parachute and its soldier
      g.beginPath(); g.moveTo(18, 40); g.quadraticCurveTo(48, -2, 78, 40); g.quadraticCurveTo(70, 34, 63, 40); g.quadraticCurveTo(55, 34, 48, 40); g.quadraticCurveTo(41, 34, 33, 40); g.quadraticCurveTo(26, 34, 18, 40); g.closePath();
      fillInk(metal(10, 40, '#f1efe2', '#a7a393'));
      for (const sx of [18, 33, 48, 63, 78]) { g.beginPath(); g.moveTo(sx, 40); g.lineTo(48, 62); g.strokeStyle = 'rgba(10,10,10,0.75)'; g.lineWidth = 1.2; g.stroke(); }
      soldier(48, 72, 0.62);
      if (id === 'airborne') { plane(80, 18, 0.45, 0.4, 'prop'); }
      break;
    }
    case 'airstrike': {   // a jet diving, two missiles ahead and a strike below
      fire(66, 72, 16);
      for (const [mx, my] of [[56, 58], [70, 50]]) { g.beginPath(); g.moveTo(mx - 12, my - 12); g.lineTo(mx, my); g.strokeStyle = 'rgba(255,230,180,0.75)'; g.lineWidth = 2; g.stroke(); circle(mx, my, 2.4); g.fillStyle = '#fff'; g.fill(); }
      plane(34, 34, 0.95, -Math.PI * 0.25 + Math.PI / 2 + Math.PI, 'jet');
      break;
    }
    case 'sniper':
    case 'marksman': {   // a scope's sight on a target
      circle(48, 48, 30); fillInk(metal(18, 78, '#1d2224', '#0a0c0d'), 3);
      ring(48, 48, 30, '#c9ccc2');
      g.beginPath(); g.moveTo(18, 48); g.lineTo(40, 48); g.moveTo(56, 48); g.lineTo(78, 48); g.moveTo(48, 18); g.lineTo(48, 40); g.moveTo(48, 56); g.lineTo(48, 78);
      g.strokeStyle = '#e8402a'; g.lineWidth = 2; g.stroke();
      circle(48, 48, 2.4); g.fillStyle = '#e8402a'; g.fill();
      for (const t of [-14, -7, 7, 14]) { g.beginPath(); g.moveTo(48 + t, 45); g.lineTo(48 + t, 51); g.strokeStyle = '#e8402a'; g.lineWidth = 1.2; g.stroke(); }
      break;
    }
    case 'heavybomb': {   // a bomber and a line of bombs along a marked corridor
      g.setLineDash([5, 4]); g.beginPath(); g.rect(16, 54, 64, 22); g.strokeStyle = 'rgba(255,90,60,0.9)'; g.lineWidth = 1.6; g.stroke(); g.setLineDash([]);
      for (let i = 0; i < 4; i++) fire(24 + i * 16, 66, 8 + (i % 2) * 2);
      plane(48, 28, 0.95, Math.PI / 2, 'bomber');
      break;
    }
    case 'suppress': {   // a defence turret silenced by an electronic pulse
      for (const r of [14, 24, 34]) ring(48, 50, r, 'rgba(120,190,255,0.9)', [4, 4]);
      path([[38, 64], [58, 64], [54, 46], [42, 46]]); fillInk(metal(46, 64, '#b9bdb2', '#5a5f55'));
      g.beginPath(); g.rect(46, 40, 4, -16); fillInk(metal(24, 40), 1.6);
      path([[60, 20], [52, 36], [58, 36], [50, 52], [66, 30], [60, 30], [66, 20]]); fillInk('#8fd0ff', 1.6);
      break;
    }
    // Soviets
    case 'assault': soldier(42, 56, 1.15); chevrons(72, 22, 2); break;
    case 'siege': {   // a rocket raised on its launcher, with stripes
      path([[16, 70], [64, 70], [60, 78], [20, 78]]); fillInk(metal(70, 78, '#4c5146', '#23261f'));
      for (const wx of [26, 40, 54]) { circle(wx, 78, 5); fillInk('#2a2c2d', 1.6); }
      g.save(); g.translate(40, 66); g.rotate(-0.85);
      path([[0, -5], [42, -5], [50, 0], [42, 5], [0, 5]]); fillInk(metal(-5, 5, '#e9e6d6', '#8a8676'));
      path([[2, -5], [-4, -11], [8, -5]]); fillInk('#b3352b', 1.4); path([[2, 5], [-4, 11], [8, 5]]); fillInk('#b3352b', 1.4);
      g.restore();
      chevrons(74, 22, 2);
      break;
    }
    case 'barrage': for (const [x, y] of [[30, 26], [52, 18], [70, 32]]) shell(x, y, 1.05, Math.PI * 0.55); fire(48, 74, 18); break;
    case 'erepair': {   // a wrench crossed over a gear with a green pulse
      ring(48, 50, 36, 'rgba(120,230,140,0.85)', [5, 4]);
      gear(48, 52, 18); wrench(48, 48, 1.15, Math.PI * 0.25);
      g.beginPath(); g.rect(64, 16, 6, 18); g.rect(58, 22, 18, 6); g.fillStyle = '#5fdc6c'; g.fill(); ink(1.4);
      break;
    }
    case 'rbat': {   // a pod of six rockets on a truck
      path([[14, 70], [70, 70], [66, 78], [18, 78]]); fillInk(metal(70, 78, '#4c5146', '#23261f'));
      for (const wx of [24, 42, 60]) { circle(wx, 78, 5); fillInk('#2a2c2d', 1.6); }
      g.save(); g.translate(40, 60); g.rotate(-0.5);
      g.beginPath(); g.rect(-6, -14, 44, 24); fillInk(metal(-14, 10, '#b0b5a6', '#555b4c'));
      for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { circle(38, -8 + k * 8 + r * 0, 3.2); g.fillStyle = '#121314'; g.fill(); }
      g.restore();
      for (const [x, y] of [[66, 24], [78, 14]]) { g.beginPath(); g.moveTo(x - 12, y + 10); g.lineTo(x, y); g.strokeStyle = 'rgba(255,200,120,0.8)'; g.lineWidth = 2; g.stroke(); circle(x, y, 2.6); g.fillStyle = '#ffd27a'; g.fill(); }
      break;
    }
    case 'carpet': {   // two bombers over a blanket of blasts
      for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) fire(22 + k * 17 + r * 8, 62 + r * 14, 8);
      plane(32, 28, 0.72, Math.PI / 2, 'bomber'); plane(64, 34, 0.72, Math.PI / 2, 'bomber');
      break;
    }
    case 'saturate': {   // shells raining into a wide marked circle
      ring(48, 62, 30, 'rgba(255,90,60,0.95)', [6, 4]);
      for (const [x, y] of [[22, 20], [38, 12], [56, 16], [74, 22], [30, 36], [62, 34]]) shell(x, y, 0.75, Math.PI * 0.55);
      fire(40, 66, 11); fire(58, 60, 9); fire(50, 76, 8);
      break;
    }
    // Rebels
    case 'skirmtrain': truck(44, 58, 1.2); chevrons(74, 20, 2); break;
    case 'fieldshop': {   // a wrench over a truck wheel
      ring(48, 50, 36, 'rgba(120,230,140,0.85)', [5, 4]);
      circle(48, 54, 20); fillInk('#2a2c2d', 2.4); circle(48, 54, 9); fillInk(metal(45, 63, '#c9ccc2', '#6c7068'), 1.6);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; circle(48 + Math.cos(a) * 5, 54 + Math.sin(a) * 5, 1.3); g.fillStyle = '#25282a'; g.fill(); }
      wrench(52, 40, 1.05, -Math.PI * 0.3);
      break;
    }
    case 'tunnel': {   // militia coming up out of a tunnel
      arch(48, 76, 52, 50);
      soldier(40, 66, 0.55); soldier(56, 70, 0.5);
      arrow(76, 66, 78, 30, '#e9c35a');
      break;
    }
    case 'salvage': {   // scrap and coins
      gear(36, 44, 13);
      path([[50, 30], [72, 26], [78, 40], [62, 46]]); fillInk(metal(26, 46, '#a8a291', '#5c574a'), 1.8);
      coin(56, 70, 13); coin(42, 76, 11); coin(68, 80, 9);
      break;
    }
    case 'seize': {   // a hand-held hook on a wreck's wheel
      tank(46, 62, 0.95, 0.6);
      g.beginPath(); g.moveTo(74, 14); g.lineTo(62, 48); g.strokeStyle = '#08090a'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#d7c9a4'; g.lineWidth = 2.4; g.stroke();
      g.beginPath(); g.arc(58, 52, 7, -Math.PI * 0.1, Math.PI * 1.1); g.strokeStyle = '#08090a'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#e9c35a'; g.lineWidth = 2.6; g.stroke();
      break;
    }
    case 'fwdexit': {   // a new tunnel mouth far forward, an arrow from home to it
      arch(68, 74, 40, 40);
      g.setLineDash([4, 4]); g.beginPath(); g.moveTo(14, 78); g.quadraticCurveTo(28, 34, 60, 40); g.strokeStyle = 'rgba(233,195,90,0.9)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
      arrow(54, 40, 66, 52, '#e9c35a');
      circle(14, 78, 5); fillInk(gold(), 1.6);
      break;
    }
    case 'screen': {   // a vehicle half hidden in drifting smoke
      truck(46, 62, 1.0);
      smoke(28, 56, 14, 0.82); smoke(66, 52, 13, 0.78); smoke(48, 40, 12, 0.7);
      break;
    }
    // The overhaul's doctrines (2026-12-12): the same helpers, one motif each.
    case 'drills': soldier(36, 58, 0.95); ring(66, 34, 14, 'rgba(120,230,140,0.9)'); path([[66, 26], [66, 42]]); ink(4); path([[58, 34], [74, 34]]); ink(4); break;
    case 'rangefind': {   // a tank and a red beam to a target ring
      tank(40, 64, 0.95); ring(76, 26, 10, '#e9c35a');
      g.beginPath(); g.moveTo(58, 52); g.lineTo(74, 28); g.strokeStyle = 'rgba(255,60,40,0.95)'; g.lineWidth = 2; g.stroke();
      break;
    }
    case 'logistics': case 'massprod': {   // two vehicles in a row with a speed arrow
      tank(36, 46, 0.7); tank(60, 72, 0.7); arrow(14, 86, 40, 86, '#e9c35a'); arrow(56, 24, 84, 24, '#e9c35a'); break;
    }
    case 'composite': case 'hulls': case 'scrapplate': {   // a tank behind a layered plate
      tank(48, 62, 1.0);
      for (let k = 0; k < 3; k++) { path([[20 + k * 5, 18 + k * 4], [70 + k * 5, 18 + k * 4], [74 + k * 5, 26 + k * 4], [24 + k * 5, 26 + k * 4]]); fillInk(id === 'scrapplate' ? metal(18, 34, '#b07a4a', '#5a3820') : metal(18, 34), 1.4); }
      break;
    }
    case 'aces': plane(46, 52, 1.1, -0.5, 'jet'); chevrons(76, 22, 2); break;
    case 'fieldcrews': case 'undergr': {   // a wrench and a green pulse (underground: over a tunnel mouth)
      if (id === 'undergr') arch(48, 80, 50, 46); else tank(46, 68, 0.9);
      ring(48, 38, 22, 'rgba(120,230,140,0.85)', [5, 4]); wrench(50, 36, 0.8, -Math.PI * 0.3);
      break;
    }
    case 'conscript': case 'recruit': {   // three soldiers and a speed arrow
      soldier(28, 62, 0.62); soldier(48, 58, 0.62); soldier(68, 62, 0.62); arrow(18, 88, 78, 88, '#e9c35a'); break;
    }
    case 'ironwill': soldier(44, 58, 1.1); ring(48, 50, 36, '#c94a3a'); break;
    case 'tankdrill': tank(44, 60, 1.15); chevrons(74, 20, 2); break;
    case 'agitprop': {   // a loudspeaker on a pole with sound arcs
      g.beginPath(); g.rect(30, 40, 4, 48); fillInk(metal(40, 88), 1.6);
      path([[34, 36], [60, 22], [60, 56], [34, 44]]); fillInk(metal(22, 56, '#e0d6b8', '#8a7a52'));
      for (const r of [10, 18, 26]) { g.beginPath(); g.arc(60, 39, r, -0.7, 0.7); g.strokeStyle = '#08090a'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#e9c35a'; g.lineWidth = 2.4; g.stroke(); }
      break;
    }
    case 'mobvets': soldier(30, 62, 0.7); soldier(54, 60, 0.7); fire(76, 66, 9); chevrons(74, 20, 2); break;
    case 'ambush': soldier(40, 62, 1.0); smoke(66, 66, 12, 0.7); chevrons(74, 20, 2); break;
    case 'rapid': { arch(30, 78, 34, 34); arch(72, 78, 34, 34); arrow(30, 40, 72, 40, '#e9c35a'); arrow(30, 52, 72, 52, '#e9c35a'); break; }
    case 'siegecrews': { truck(44, 66, 1.0); for (const [x, y] of [[62, 20], [78, 30]]) shell(x, y, 0.8, 2.4); fire(74, 52, 12); break; }
    case 'rs:tunnelx': { arch(48, 76, 66, 52); for (const x of [30, 48, 66]) soldier(x, 64, 0.42); arrow(14, 30, 82, 30, '#e9c35a'); break; }
    case 'rs:tunnelgun': {   // a machine gun with a muzzle flash
      g.beginPath(); g.rect(18, 46, 34, 12); fillInk(metal(46, 58), 1.8);
      for (const y of [48, 52, 56]) { g.beginPath(); g.rect(52, y - 1, 26, 2.4); fillInk(metal(y - 1, y + 2, '#e4e6dc', '#7c8272'), 1.2); }
      g.beginPath(); g.rect(26, 58, 6, 20); fillInk(metal(58, 78), 1.6); fire(84, 52, 10);
      break;
    }
    case 'rs:tunnelfort': { arch(48, 78, 54, 50); for (const [x, y] of [[20, 80], [32, 84], [64, 84], [76, 80], [26, 72], [70, 72]]) { g.beginPath(); g.ellipse(x, y, 8, 4.5, 0, 0, Math.PI * 2); fillInk('#b4a47c', 1.4); } break; }
    case 'rs:armup': { soldier(40, 60, 1.0); fire(70, 30, 12); break; }
    // Research (UPGRADES in data.js; ids 'rs:<id>', resIconURL): the same plate, a motif for what the research does.
    case 'rs:comanche': {   // a helicopter's top view with a missile pod
      g.save(); g.translate(48, 52);
      path([[0, -30], [6, -16], [6, 14], [2, 28], [-2, 28], [-6, 14], [-6, -16]]); fillInk(metal(-30, 28));
      g.beginPath(); g.rect(-20, -2, 40, 6); fillInk(metal(-2, 4, '#c9ccc2', '#6c7068'), 1.8);
      for (const x of [-20, 16]) { g.beginPath(); g.rect(x, -6, 4, 14); fillInk(gold(), 1.4); }
      g.beginPath(); g.moveTo(-34, -24); g.lineTo(34, 16); g.moveTo(34, -24); g.lineTo(-34, 16); g.strokeStyle = 'rgba(220,224,214,0.55)'; g.lineWidth = 3; g.stroke();
      g.restore(); break;
    }
    case 'rs:teslatank': {   // a tank under a lightning arc
      tank(46, 64, 1.05, 0.5);
      path([[52, 10], [38, 34], [50, 34], [40, 52], [64, 26], [52, 26], [62, 10]]); fillInk(metal(10, 52, '#e8f6ff', '#5ab0ff'), 1.8);
      break;
    }
    case 'rs:sniper': case 'rs:optics': case 'rs:fieldoptics': {   // a scope's cross on a soldier; Optics: a pair of lenses
      soldier(40, 62, 0.95);
      if (id === 'rs:sniper') { ring(66, 30, 14, '#e9c35a'); g.beginPath(); g.moveTo(66, 12); g.lineTo(66, 48); g.moveTo(48, 30); g.lineTo(84, 30); g.strokeStyle = '#e9c35a'; g.lineWidth = 1.6; g.stroke(); }
      else { for (const x of [60, 76]) { circle(x, 26, 8); fillInk(metal(18, 34, '#2c3134', '#0d0f10'), 2); circle(x - 2, 24, 3); g.fillStyle = 'rgba(160,220,255,0.75)'; g.fill(); } g.beginPath(); g.rect(64, 23, 4, 5); fillInk('#3a3d40', 1.2); }
      break;
    }
    case 'rs:hulls': case 'rs:plating': case 'rs:workshop': {   // a tank behind an armour plate
      tank(40, 64, 0.95);
      path([[58, 22], [82, 26], [82, 48], [70, 62], [58, 48]]); fillInk(metal(22, 62, '#e0e2d8', '#5c6056'));
      for (const [x, y] of [[62, 28], [78, 31], [62, 46], [78, 46]]) { circle(x, y, 1.8); g.fillStyle = '#25282a'; g.fill(); }
      if (id === 'rs:workshop') wrench(30, 28, 0.7, -Math.PI * 0.25);
      break;
    }
    case 'rs:turnaround': case 'rs:counter': {   // a jet; Turnaround: a clock arrow; Countermeasures: flares falling behind it
      plane(48, 40, 0.95, 0, 'jet');
      if (id === 'rs:counter') for (const [x, y] of [[22, 66], [36, 76], [60, 76], [74, 66], [48, 84]]) { fire(x, y, 7); }
      else { g.beginPath(); g.arc(48, 46, 34, Math.PI * 0.2, Math.PI * 0.9); g.strokeStyle = '#08090a'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#e9c35a'; g.lineWidth = 3; g.stroke(); arrow(22, 72, 16, 60, '#e9c35a'); }
      break;
    }
    case 'rs:reserve': soldier(34, 60, 0.85); soldier(60, 62, 0.85); chevrons(76, 18, 1); break;
    case 'rs:fieldserv': case 'rs:salvrep': {   // a wrench over a wheel; Salvage Repairs: scrap feeding it
      ring(48, 50, 36, 'rgba(120,230,140,0.85)', [5, 4]);
      circle(48, 56, 18); fillInk('#2a2c2d', 2.4); circle(48, 56, 8); fillInk(metal(48, 64, '#c9ccc2', '#6c7068'), 1.6);
      wrench(54, 40, 0.95, -Math.PI * 0.3);
      if (id === 'rs:salvrep') { path([[14, 20], [30, 16], [34, 28], [20, 32]]); fillInk(metal(16, 32, '#a8a291', '#5c574a'), 1.6); gear(24, 70, 8); }
      break;
    }
    case 'rs:escort': {   // a shield before a tank, a missile broken on it
      tank(36, 70, 0.75);
      path([[60, 14], [84, 22], [82, 46], [60, 62], [40, 46], [38, 22]]); fillInk(metal(14, 62, '#c9d6e8', '#4a5f80'));
      path([[60, 22], [76, 27], [75, 44], [60, 54]]); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fill();
      fire(26, 28, 10);
      break;
    }
    case 'rs:incendiary': {   // a flame thrower's fireball
      fire(56, 44, 26); fire(36, 58, 14);
      g.beginPath(); g.rect(10, 62, 26, 8); fillInk(metal(62, 70, '#c9ccc2', '#6c7068'), 1.8);
      break;
    }
    case 'rs:relay': {   // a radio mast with waves over a green pulse
      ring(48, 62, 28, 'rgba(120,230,140,0.85)', [5, 4]);
      path([[44, 70], [52, 70], [50, 18], [46, 18]]); fillInk(metal(18, 70));
      for (const r of [10, 18, 26]) { g.beginPath(); g.arc(48, 22, r, -Math.PI * 0.85, -Math.PI * 0.15); g.strokeStyle = '#08090a'; g.lineWidth = 4.5; g.stroke(); g.strokeStyle = '#e9c35a'; g.lineWidth = 2.2; g.stroke(); }
      break;
    }
    case 'rs:sweep': {   // a radar dish and a sweep across the map
      g.save(); circle(48, 52, 36); g.clip();
      const sw = g.createConicGradient ? g.createConicGradient(-Math.PI / 2, 48, 52) : null;
      if (sw) { sw.addColorStop(0, 'rgba(120,230,140,0.75)'); sw.addColorStop(0.22, 'rgba(120,230,140,0)'); sw.addColorStop(1, 'rgba(120,230,140,0)'); g.fillStyle = sw; g.fillRect(0, 0, 96, 96); }
      g.restore();
      ring(48, 52, 36, 'rgba(120,230,140,0.85)'); ring(48, 52, 20, 'rgba(120,230,140,0.5)');
      g.beginPath(); g.ellipse(48, 56, 16, 9, -0.4, 0, Math.PI * 2); fillInk(metal(46, 66));
      g.beginPath(); g.rect(46, 60, 4, 14); fillInk(metal(60, 74), 1.6);
      break;
    }
    case 'rs:rack': {   // a tank with a rocket pod on its turret
      tank(44, 66, 1.05);
      g.save(); g.translate(40, 44); g.rotate(-0.25);
      g.beginPath(); g.rect(-10, -8, 24, 10); fillInk(metal(-8, 2, '#b0b5a6', '#555b4c'));
      for (let k = 0; k < 3; k++) { circle(14, -6 + k * 3.5, 1.6); g.fillStyle = '#121314'; g.fill(); }
      g.restore();
      for (const [x, y] of [[72, 22], [84, 14]]) { g.beginPath(); g.moveTo(x - 14, y + 8); g.lineTo(x, y); g.strokeStyle = 'rgba(255,200,120,0.8)'; g.lineWidth = 2; g.stroke(); circle(x, y, 2.6); g.fillStyle = '#ffd27a'; g.fill(); }
      break;
    }
    default: {   // a star
      g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 12 : 28; g.lineTo(48 + Math.cos(a) * r, 50 + Math.sin(a) * r); } g.closePath(); fillInk(gold());
    }
  }
}
// A research's icon (the research panel in ui.js): the same plate and paint, the motif from the 'rs:' cases above.
const resIconURL = (id, faction) => genIconURL('rs:' + id, faction);
if (typeof module !== 'undefined') module.exports = { genIconURL, genIconPaint, resIconURL };
