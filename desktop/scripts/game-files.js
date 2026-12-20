'use strict';
// The game files the PC and Mac apps carry (desktop/game), shared by prep.js and prep-private.js. A new asset folder the game
// loads goes in DIRS. 2026.12.12.1 added tpack/, pics/, textures/ and grounds-hd/ but only prep-private.js listed them, so the
// released app had no tpack/cliff.js, src/tpack.js threw at load and the menu never came up (black screen and radar,
// fixed 2026.12.12.2). checkGame() now stops a build that lacks any script or stylesheet index.html loads.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const FILES = ['index.html', 'style.css', 'manifest.webmanifest'];
const DIRS = ['src', 'music', 'maps', 'icons', 'images', 'pics', 'sprites', 'sprites-hd', 'sprites-rm', 'normals', 'normals-hd', 'normals-rm',
  'grounds', 'grounds-hd', 'cliffs', 'cliffs-hd', 'textures', 'tpack', 'portraits'];   // (portraits: the PC HUD's, Phase 2.9)

function copyGame(out) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const f of FILES) fs.copyFileSync(path.join(root, f), path.join(out, f));
  for (const d of DIRS) if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true });
  checkGame(out);
}

// Every local <script src> and <link href> in index.html must be in the copy (the game's scripts share globals: one missing
// file breaks every script after it).
function checkGame(out) {
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g), ...html.matchAll(/<link[^>]*\shref="([^"]+)"/g)].map((m) => m[1].split(/[?#]/)[0])
    .filter((u) => u && !/^(https?:|data:|\/\/)/.test(u));
  const missing = refs.filter((u) => !fs.existsSync(path.join(out, u)));
  if (missing.length) throw new Error('desktop/game is missing files index.html loads (add their folder to DIRS in scripts/game-files.js): ' + missing.join(', '));
  return refs.length;
}

function appVersion() {
  const src = fs.readFileSync(path.join(root, 'src', 'version.js'), 'utf8');
  const m = /v:\s*'(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?'/.exec(src);
  if (!m) throw new Error('no version in src/version.js');
  return { game: m[0].split("'")[1], app: `${+m[1]}.${+m[2] * 100 + +m[3]}.${+(m[4] || 0)}` };
}

module.exports = { DIRS, copyGame, checkGame, appVersion };
