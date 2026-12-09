'use strict';
// Red Horizon 3D prototype (branch claude/red-horizon-3d-prototype-2x1yjx; notes in r3d/README.md). Loaded after maps.js and
// voxel.js, before ui.js. On unless the address has ?r3d=off (or the browser has no WebGL2): then the game is the 2D game
// as on main, without the prototype's map.
//
// With it on:
// - the battlefield is drawn by r3d/r3d.js (Three.js) instead of ui.js draw(); everything else (rules, AI, sidebar, input,
//   saves, replays) is the game's own, through a handful of hooks in ui.js marked "R3D";
// - the view plane the camera works in (voxel.js VIEW: toView / fromView, which ui.js's panning, zoom, centring and edge
//   limits use) gets the 3D camera's pitch, so a drag or a WASD pan moves the ground under the screen's middle as far as
//   the finger or the key says;
// - the only map offered is Copper Bluffs (maps.js `copper`), and it is the default.
const R3D_ON = (() => {
  if (typeof document === 'undefined' || typeof THREE === 'undefined') return false;
  if (/[?&]r3d=off\b/.test(location.search) || /r3d=off/.test(location.hash)) return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (_) { return false; }
})();
const R3D_PITCH = 52 * Math.PI / 180;   // the camera's look down from the horizontal (Generals-like; the 2D game's is 33.4)
if (R3D_ON) {
  VIEW.elev = R3D_PITCH; VIEW.F = Math.sin(R3D_PITCH);
  MAP_LIST.splice(0, MAP_LIST.length, 'copper');
} else {
  const i = MAP_LIST.indexOf('copper');
  if (i >= 0) MAP_LIST.splice(i, 1);
}
