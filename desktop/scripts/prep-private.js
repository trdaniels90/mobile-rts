'use strict';
// PRIVATE side-by-side test app (Red Horizon Rebels Test): copies the game into desktop/game with every asset folder the game
// loads, sets the app version from src/version.js (as prep.js), and writes game/private-build.json, which main.js reads: no
// updates, no network (offline), a GPU report in userData. Never released: built with private-builder.json (no publish).
//   node scripts/prep-private.js <label> [--diag] [--pctest] [--commit=<id>]
const fs = require('fs');
const path = require('path');
const { DIRS, copyGame, appVersion } = require('./game-files');
const out = path.join(__dirname, '..', 'game');
const label = process.argv[2] || 'private';
copyGame(out);
const v = appVersion(), version = v.app;
fs.writeFileSync(path.join(out, 'private-build.json'), JSON.stringify({ label, title: (process.argv.find((a) => a.startsWith('--title=')) || '').slice(8) || undefined, gameVersion: v.game, appVersion: version, builtAt: new Date().toISOString() }, null, 1));
// Optional: `--diag` turns the game's own diagnostics on in this private copy (src/diag.js: the DIAG button and its readout;
// nothing is uploaded, the app is offline), `--pctest` the PC test switches, `--commit=<id>` is shown on the readout.
const opt = process.argv.slice(3), commit = (opt.find((a) => a.startsWith('--commit=')) || '').slice(9);
{   // (every private copy: its build details for the page, and the online-only menu items hidden)
  const build = { private: label, version: v.game, app: (process.argv.find((x) => x.startsWith('--appver=')) || '').slice(9) || undefined, commit, diag: opt.includes('--diag'), pctest: opt.includes('--pctest') };
  fs.writeFileSync(path.join(out, 'private-build.js'), 'window.RH_BUILD = ' + JSON.stringify(build) + ';\n');
  const page = path.join(out, 'index.html'), html = fs.readFileSync(page, 'utf8'), tag = '<script src="src/diag.js"></script>';
  if (!html.includes(tag)) throw new Error('index.html: the diag.js script tag was not found');
  // (offline: what needs the internet is not offered: online play, leaderboard, profile and sign-in, the community site)
  const hide = '<style>#onlineBtn,#boardBtn,#profileBtn,#communityBtn{display:none!important}</style>';
  fs.writeFileSync(page, html.replace(tag, '<script src="private-build.js"></script>\n' + hide + '\n' + tag));
}
console.log('private game copied:', label, 'app version', version, 'folders', DIRS.filter((d) => fs.existsSync(path.join(out, d))).length);
