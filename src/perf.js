'use strict';
// Performance overlay (looks only, both modes; a debugging aid, off by default): Options > Graphics "Performance overlay"
// (localStorage rh-perf '1'), or ?perf=1 / ?perf=0 in the address for one load. A small box at the top left, over the view,
// redrawn twice a second: frames a second and frame time (mean and worst of the last half second, from the page's own
// frames), units on screen (art.js drawParts.nUnit) and in the battle, WebGL's draw calls and quads a frame (gl.js), and
// memory: the script heap where the browser tells it (Chrome and Edge; Safari does not), the device's memory class where
// told, and the pre-rendered vehicles' (rhveh.js: frames made, sheets held as files, decoded sheets open).
/* global G, GLR, drawParts, RHVeh */
const PerfHUD = (() => {
  const q = typeof location !== 'undefined' ? location.search : '';
  let on = false;
  try { on = typeof localStorage !== 'undefined' && localStorage.getItem('rh-perf') === '1'; } catch (_) {}
  if (/[?&]perf=1\b/.test(q)) on = true;
  if (/[?&]perf=0\b/.test(q)) on = false;
  if (typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') return { get on() { return false; }, set() {} };
  let box = null, last = performance.now(), t0 = last, n = 0, sum = 0, worst = 0;
  const MB = (b) => (b / 1048576).toFixed(1);
  function tick(t) {
    requestAnimationFrame(tick);
    const dt = t - last; last = t;
    if (!on) { if (box) box.hidden = true; t0 = t; n = sum = worst = 0; return; }
    if (dt < 1000) { n++; sum += dt; worst = Math.max(worst, dt); }
    if (t - t0 < 500 || !n) return;
    if (!box) {
      box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:6px;top:calc(var(--ts, 0px) + 34px);z-index:99;pointer-events:none;font:11px/1.35 monospace;color:#dfe;background:rgba(0,0,0,0.62);padding:3px 6px;white-space:pre;border-radius:3px';
      document.body.appendChild(box);
    }
    box.hidden = false;
    const lines = [`${(n * 1000 / (t - t0)).toFixed(0)} fps   frame ${(sum / n).toFixed(1)} ms (worst ${worst.toFixed(1)})`];
    if (typeof G !== 'undefined' && G && G.entities) {
      let total = 0; for (const e of G.entities) if (e.alive && e.kind === 'unit') total++;
      lines.push(`units ${typeof drawParts === 'object' ? drawParts.nUnit || 0 : '?'} on screen / ${total} in battle`);
    }
    if (typeof GLR !== 'undefined' && GLR && GLR.on && GLR.lit) lines.push(`WebGL ${GLR.calls || 0} draw calls, ${GLR.quads || 0} quads`);
    if (typeof GLR !== 'undefined' && GLR && GLR.lit && GLR.targets) { const t = GLR.targets(); lines.push(`Frame ${t.frame ? t.frame.join(' x ') : '-'} (${typeof FRAME_RS !== 'undefined' ? FRAME_RS : 1} px a game px), buffers ${MB(t.total)} MB, screen ${(() => { const c = document.getElementById('game'); return c ? (c.width / parseFloat(c.style.width || c.width)).toFixed(2) : '?'; })()}x, filter ${GLR.vf}`); }
    else lines.push('2D drawing (no WebGL)');
    const pm = performance.memory, mem = [];
    if (pm) mem.push(`heap ${MB(pm.usedJSHeapSize)} / ${MB(pm.jsHeapSizeLimit)} MB`);
    if (navigator.deviceMemory) mem.push(`device ~${navigator.deviceMemory} GB`);
    if (mem.length) lines.push(mem.join('   '));
    if (typeof RHVeh !== 'undefined') {
      const m = RHVeh.memory();
      lines.push(`Medium, Heavy, Light, Mammoth Tank, Ranger, APC, btr, Ore Truck (Allied, Soviet): ${RHVeh.pref === 'voxel' ? 'voxel' : ['mtank', 'htank', 'ltank', 'mammoth', 'ranger', 'apc', 'btr', 'harv', 'harv_sov'].map((t) => (RHVeh.ready(t) ? 'pre-rendered' : 'loading')).join(', ')}   frames ${MB(m.frames)} MB, files ${MB(m.files)} MB, open sheets ${MB(m.masters)} MB`);
    }
    box.textContent = lines.join('\n');
    t0 = t; n = sum = worst = 0;
  }
  requestAnimationFrame(tick);
  return { get on() { return on; }, set(v) { on = !!v; try { localStorage.setItem('rh-perf', on ? '1' : '0'); } catch (_) {} } };
})();
