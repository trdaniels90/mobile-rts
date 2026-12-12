'use strict';
// PRIVATE side-by-side test app (Red Horizon Rebels Test): copies the game into desktop/game with every asset folder the game
// loads, sets the app version from src/version.js (as prep.js), and writes game/private-build.json, which main.js reads: no
// updates, no network (offline), a GPU report in userData. Never released: built with private-builder.json (no publish).
//   node scripts/prep-private.js <label>
const fs = require('fs');
const path = require('path');
const { DIRS, copyGame, appVersion } = require('./game-files');
const out = path.join(__dirname, '..', 'game');
const label = process.argv[2] || 'private';
copyGame(out);
const v = appVersion(), version = v.app;
fs.writeFileSync(path.join(out, 'private-build.json'), JSON.stringify({ label, gameVersion: v.game, appVersion: version, builtAt: new Date().toISOString() }, null, 1));
console.log('private game copied:', label, 'app version', version, 'folders', DIRS.filter((d) => fs.existsSync(path.join(out, d))).length);
