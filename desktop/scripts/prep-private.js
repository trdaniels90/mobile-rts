'use strict';
// PRIVATE side-by-side test app (Red Horizon Rebels Test): copies the game into desktop/game with every asset folder the game
// loads, sets the app version from src/version.js (as prep.js), and writes game/private-build.json, which main.js reads: no
// updates, no network (offline), a GPU report in userData. Never released: built with private-builder.json (no publish).
//   node scripts/prep-private.js <label>
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const out = path.join(__dirname, '..', 'game');
const label = process.argv[2] || 'private';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'style.css', 'manifest.webmanifest']) fs.copyFileSync(path.join(root, f), path.join(out, f));
const DIRS = ['src', 'music', 'maps', 'icons', 'images', 'pics', 'sprites', 'sprites-hd', 'sprites-rm', 'normals', 'normals-hd', 'normals-rm',
  'grounds', 'grounds-hd', 'cliffs', 'cliffs-hd', 'textures', 'tpack'];
for (const d of DIRS) if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true });
const src = fs.readFileSync(path.join(root, 'src', 'version.js'), 'utf8');
const m = /v:\s*'(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?'/.exec(src);
if (!m) throw new Error('no version in src/version.js');
const version = `${+m[1]}.${+m[2] * 100 + +m[3]}.${+(m[4] || 0)}`;
fs.writeFileSync(path.join(out, 'private-build.json'), JSON.stringify({ label, gameVersion: m[0].split("'")[1], appVersion: version, builtAt: new Date().toISOString() }, null, 1));
console.log('private game copied:', label, 'app version', version, 'folders', DIRS.filter((d) => fs.existsSync(path.join(out, d))).length);
