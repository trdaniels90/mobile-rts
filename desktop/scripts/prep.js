'use strict';
// Copies the game files into desktop/game (scripts/game-files.js: one folder list with prep-private.js) and sets the app
// version from src/version.js. The game's versions look like 2026.11.07 or 2026.11.07.1, which are not valid semver, so the
// app uses YEAR.MMDD.N (2026.1107.0, 2026.1107.1). That still always increases.
const fs = require('fs');
const path = require('path');
const { copyGame, appVersion } = require('./game-files');
copyGame(path.join(__dirname, '..', 'game'));
const version = appVersion().app;
const pkgPath = path.join(__dirname, '..', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.version = version;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
console.log('game copied; app version', version);
