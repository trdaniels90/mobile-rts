#!/usr/bin/env node
// Release version selection (Phase 2.13). Taylor picks the release date; this sets the candidate's version from it, and nothing else.
//
//   node tools/release/set-version.js <candidate tree> <YYYY-MM-DD> [--write] [--ref origin/main] [--git <repo>]
//                                     [--rollback-tree <tree>] [--rollback-date YYYY-MM-DD] [--allow-past]
//
// What it does:
//   - reads the candidate's src/version.js: its first RELEASES entry is the private candidate (e.g. 2026.12.20);
//   - reads the current PUBLIC version from the local git objects only (`git show <ref>:src/version.js`, ref origin/main by
//     default): no fetch, no network. It prints when the remote-tracking ref was last updated; Taylor runs `git fetch` first;
//   - picks the version for the chosen date: YYYY.MM.DD, or YYYY.MM.DD.N when the public history (or a Windows release tag) already
//     has that day, N one above the highest taken that day;
//   - checks: the new version is above every public version; the candidate's second RELEASES entry IS the current public version (a
//     newer public release means: merge it first); the Windows app version (desktop/scripts/game-files.js appVersion: YEAR.MMDD.N,
//     as prep.js sets it in CI, .github/workflows/desktop.yml) is valid semver and above every local v* release tag, which is what
//     electron-updater needs (it only installs a higher version); the game server reads the same VERSION (server.js
//     base.get('VERSION') from src/version.js, which the Dockerfile copies), so the server built from this tree matches;
//   - derives the matching rollback version: the next forward version after the new one (D -> D.1, D.n -> D.n+1), with its app
//     version above the candidate's;
//   - prints the diff. Without --write it changes nothing. With --write it rewrites only the first entry's `v:` and `date:` in
//     src/version.js (and, with --rollback-tree, only that tree's first entry, which must be a "Rollback to ..." entry), then checks
//     that git sees no other change and that the server's headless loader reports the new VERSION.
// Never commits, pushes, fetches, tags or publishes. Exit 0: every check ok; 1: a check failed (nothing written); 2: usage.
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), vm = require('vm');

const argv = process.argv.slice(2);
const flag = (k) => argv.includes('--' + k);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && /^--(ref|git|rollback-tree|rollback-date)$/.test(argv[i - 1])));
if (pos.length !== 2 || !/^\d{4}-\d{2}-\d{2}$/.test(pos[1])) {
  console.error('usage: node tools/release/set-version.js <candidate tree> <YYYY-MM-DD> [--write] [--ref origin/main] [--git <repo>] [--rollback-tree <tree>] [--rollback-date YYYY-MM-DD]');
  process.exit(2);
}
const TREE = path.resolve(pos[0]), DATE = pos[1], WRITE = flag('write');
const REF = opt('ref', 'origin/main'), GITDIR = path.resolve(opt('git', TREE));
const RBTREE = opt('rollback-tree') ? path.resolve(opt('rollback-tree')) : null, RBDATE = opt('rollback-date', DATE);

let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; return c; };
const say = (m) => console.log('     ' + m);
const git = (dir, ...a) => cp.execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// ---- versions ----
const parse = (v) => v.split('.').map(Number);
const cmpV = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return Math.sign(d); } return 0; };
const day = (v) => parse(v).slice(0, 3).join('.');
const suffix = (v) => parse(v)[3] || 0;
// The Windows app version, exactly as desktop/scripts/game-files.js appVersion() derives it (checked against the real function below).
const appOf = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/.exec(v); return m ? `${+m[1]}.${+m[2] * 100 + +m[3]}.${+(m[4] || 0)}` : null; };
const semverOk = (s) => /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s || '');
const cmpSem = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]); return 0; };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dateText = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const validDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };

const ENTRY = /\{ v: '(\d+(?:\.\d+)+)', date: '([^']*)'/g;
const entries = (src) => [...src.matchAll(ENTRY)].map((m) => ({ v: m[1], date: m[2], index: m.index, text: m[0] }));
const versionOfSrc = (src) => vm.runInNewContext(src + '\n;VERSION', {});   // what every loader (page, sw.js, headless server) reads

// ---- inputs ----
const vfile = path.join(TREE, 'src/version.js');
const src = fs.readFileSync(vfile, 'utf8');
const cand = entries(src);
if (!ok(cand.length >= 2, `${vfile}: ${cand.length} RELEASES entries read`)) process.exit(1);
console.log(`candidate tree ${TREE}`);
try { say(`commit ${git(TREE, 'rev-parse', 'HEAD')}${git(TREE, 'status', '--porcelain', '--untracked-files=no') ? ' (uncommitted changes)' : ''}`); } catch (_) { say('not a git tree'); }
say(`first entry (the private candidate): ${cand[0].v}, '${cand[0].date}'; VERSION ${versionOfSrc(src)}`);
ok(validDate(DATE), `the chosen release date ${DATE} is a real date`);
const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;   // this machine's local date
ok(DATE >= today || flag('allow-past'), `the chosen date ${DATE} is not before today (${today}, this machine's local date)` + (DATE < today ? ': a release date must not be in the past (--allow-past only for tests)' : ''));

// Public version from local git objects only.
let pubSrc, pubRev;
try { pubSrc = git(GITDIR, 'show', `${REF}:src/version.js`); pubRev = git(GITDIR, 'rev-parse', '--short=8', REF); }
catch (e) { ok(false, `read ${REF}:src/version.js from the local git objects of ${GITDIR}: ${String(e.stderr || e.message).trim()}`); process.exit(1); }
const pub = entries(pubSrc);
const PUBV = pub[0].v;
console.log(`public (local git objects, no fetch): ${REF} = ${pubRev}, VERSION ${PUBV}`);
try {
  const gd = git(GITDIR, 'rev-parse', '--git-common-dir');
  const gdir = path.resolve(GITDIR, gd);
  const refLog = path.join(gdir, 'logs/refs/remotes', REF);
  const fh = path.join(gdir, 'FETCH_HEAD');
  const when = fs.existsSync(refLog) ? fs.statSync(refLog).mtime : fs.existsSync(fh) ? fs.statSync(fh).mtime : null;
  say(`${REF} last updated locally: ${when ? when.toISOString() : 'unknown'}; Taylor runs \`git fetch origin\` before this, so it is current`);
} catch (_) {}
const tags = (() => { try { return git(GITDIR, 'tag', '--list', 'v*').split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).map((t) => t.slice(1)); } catch (_) { return []; } })();
const newestTag = tags.slice().sort(cmpSem).pop() || null;
say(`newest local Windows release tag: ${newestTag ? 'v' + newestTag : 'none'} (${tags.length} v* tags)`);

// ---- previous public version: the candidate must be built on it ----
ok(cand[1].v === PUBV, `the candidate's previous entry ${cand[1].v} is the current public version ${PUBV}` +
  (cand[1].v === PUBV ? '' : ': a newer public release is out (or the candidate is not based on it): merge it first'));
const candPublic = new Set(cand.slice(1).map((e) => e.v));
const missing = pub.map((e) => e.v).filter((v) => !candPublic.has(v));
ok(!missing.length, `every public version is in the candidate's history${missing.length ? ' (missing: ' + missing.slice(0, 5).join(', ') + ')' : ''}`);
ok(!pub.some((e) => e.v === cand[0].v) || cand[0].v !== PUBV, `the candidate's own entry ${cand[0].v} is not already public`);

// ---- the new version ----
const D = DATE.replace(/-/g, '.');
const takenGame = new Set(pub.map((e) => e.v));
// A Windows tag YEAR.MMDD.N stands for the game version YEAR.MM.DD(.N).
for (const t of tags) { const [y, md, n] = t.split('.').map(Number); const g = `${y}.${String(Math.floor(md / 100)).padStart(2, '0')}.${String(md % 100).padStart(2, '0')}`; takenGame.add(n ? `${g}.${n}` : g); }
const sameDay = [...takenGame].filter((v) => day(v) === D);
const NEWV = sameDay.length ? `${D}.${Math.max(...sameDay.map(suffix)) + 1}` : D;
const RBV = `${D}.${suffix(NEWV) + 1}`;
console.log(`\nchosen date ${DATE} -> release version ${NEWV}` + (sameDay.length ? ` (already taken that day: ${sameDay.sort(cmpV).join(', ')})` : ''));
console.log(`matching rollback version (next forward version) ${RBV}`);
ok(cmpV(NEWV, PUBV) > 0, `${NEWV} is above the public version ${PUBV}`);
ok([...takenGame].every((v) => cmpV(NEWV, v) > 0), `${NEWV} is above every public version and Windows tag`);
ok(!takenGame.has(RBV) && cmpV(RBV, NEWV) > 0, `the rollback version ${RBV} is above ${NEWV} and not taken`);

// ---- Windows app ordering ----
const gf = path.join(TREE, 'desktop/scripts/game-files.js');
let realApp = null;
try { delete require.cache[require.resolve(gf)]; realApp = require(gf).appVersion(); } catch (e) { say('game-files.js appVersion(): ' + e.message); }
ok(realApp && realApp.game === versionOfSrc(src) && realApp.app === appOf(realApp.game),
  `desktop/scripts/game-files.js appVersion() on the tree gives ${realApp && realApp.app} for ${realApp && realApp.game}, the same rule as this tool`);
const NEWAPP = appOf(NEWV), RBAPP = appOf(RBV), PUBAPP = appOf(PUBV);
ok(semverOk(NEWAPP) && semverOk(RBAPP), `app versions are valid semver: release ${NEWAPP}, rollback ${RBAPP}`);
ok(cmpSem(NEWAPP, PUBAPP) > 0, `Windows: ${NEWAPP} is above the public app version ${PUBAPP}`);
if (newestTag) ok(cmpSem(NEWAPP, newestTag) > 0, `Windows: ${NEWAPP} is above the newest release tag v${newestTag} (electron-updater installs only a higher version)`);
ok(cmpSem(RBAPP, NEWAPP) > 0, `Windows: the rollback app version ${RBAPP} is above the release's ${NEWAPP}`);
ok(!tags.includes(NEWAPP) && !tags.includes(RBAPP), `no release tag v${NEWAPP} or v${RBAPP} exists yet`);
const wf = fs.readFileSync(path.join(TREE, '.github/workflows/desktop.yml'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(TREE, 'desktop/package.json'), 'utf8'));
const prep = fs.readFileSync(path.join(TREE, 'desktop/scripts/prep.js'), 'utf8');
const mainJs = fs.readFileSync(path.join(TREE, 'desktop/main.js'), 'utf8');
ok(/branches:\s*\[main\]/.test(wf) && /src\/version\.js/.test(wf) && /npm run release\b/.test(wf),
  'desktop.yml builds and publishes on a push of src/version.js to main (npm run release)');
ok(/npm run prep/.test(pkg.scripts.release) && /appVersion\(\)\.app/.test(prep) && /pkg\.version = version/.test(prep),
  'the app version comes from src/version.js at build time (prep.js sets package.json; its committed value ' + pkg.version + ' is not used)');
ok(!/allowDowngrade\s*=\s*true/.test(mainJs), 'desktop/main.js does not allow downgrades (a rollback must be a higher version)');

// ---- server ----
const server = fs.readFileSync(path.join(TREE, 'server/server.js'), 'utf8');
const headless = fs.readFileSync(path.join(TREE, 'server/headless.js'), 'utf8');
const docker = fs.readFileSync(path.join(TREE, 'Dockerfile'), 'utf8');
const dign = fs.readFileSync(path.join(TREE, '.dockerignore'), 'utf8');
ok(/const VERSION = base\.get\('VERSION'\)/.test(server) && /'version\.js'/.test(headless) && /COPY src\/ src\//.test(docker) && !/version\.js/.test(dign),
  'the server takes VERSION from the same src/version.js (headless loader; the Dockerfile copies src/): a server deployed from this commit matches');
ok(/m\.v !== VERSION/.test(server), 'the server refuses any other client version (join check), so client and server must go out from one commit');

// ---- the edit ----
const setEntry = (text, e, v, dt) => text.slice(0, e.index) + `{ v: '${v}', date: '${dt}'` + text.slice(e.index + e.text.length);
const newSrc = setEntry(src, cand[0], NEWV, dateText(DATE));
ok(versionOfSrc(newSrc) === NEWV, `after the edit VERSION evaluates to ${NEWV} (page, sw.js cache 'red-horizon-${NEWV}', server)`);
ok(appOf(versionOfSrc(newSrc)) === NEWAPP, `after the edit the Windows app version is ${NEWAPP}`);
const diff = (file, a, b) => {
  const x = a.split('\n'), y = b.split('\n'), out = [`--- a/${file}`, `+++ b/${file}`];
  if (x.length !== y.length) return out.concat(['(line count changed: refused)']).join('\n');
  x.forEach((l, i) => { if (l !== y[i]) out.push(`@@ line ${i + 1} @@`, '-' + l, '+' + y[i]); });
  return out.length === 2 ? '(no change)' : out.join('\n');
};
console.log('\n' + diff('src/version.js', src, newSrc));

let rb = null;
if (RBTREE) {
  const rf = path.join(RBTREE, 'src/version.js');
  const rsrc = fs.readFileSync(rf, 'utf8');
  const re = entries(rsrc);
  const title = (rsrc.slice(re[0].index).match(/title: '([^']*)'/) || [])[1] || '';
  console.log(`\nrollback tree ${RBTREE}: first entry ${re[0].v} '${title}'`);
  ok(/^Rollback to /.test(title), 'its first entry is a "Rollback to ..." entry');
  ok(re[1] && re[1].v === PUBV, `its previous entry ${re[1] && re[1].v} is the public version ${PUBV} (the rollback ships the public code)`);
  ok(validDate(RBDATE) && RBDATE >= DATE, `the rollback date ${RBDATE} is not before the release date`);
  const rnew = setEntry(rsrc, re[0], RBV, dateText(RBDATE));
  console.log(diff('src/version.js (rollback tree)', rsrc, rnew));
  rb = { file: rf, text: rnew, tree: RBTREE };
}

if (fails) { console.log(`\nFAIL (${fails}): nothing written`); process.exit(1); }
if (!WRITE) { console.log('\nPASS (dry run: nothing written; add --write to apply)'); process.exit(0); }

// ---- write, then prove nothing else changed ----
const status = (t) => { try { return git(t, 'status', '--porcelain', '--untracked-files=no'); } catch (_) { return null; } };
const writeOne = (t, file, text, want) => {
  const before = status(t);
  fs.writeFileSync(file, text);
  const after = status(t);
  if (before !== null) {
    const changed = after.split('\n').filter(Boolean).filter((l) => !before.split('\n').includes(l));
    ok(changed.every((l) => / src\/version\.js$/.test(l)), `${t}: git sees no change outside src/version.js (${changed.join('; ') || 'already modified before'})`);
    say(git(t, 'diff', '--stat'));
  }
  const out = cp.execFileSync(process.execPath, ['-e', "const b=require(process.argv[1]).load();console.log(b.get('VERSION'))", path.join(t, 'server/headless.js')], { encoding: 'utf8' }).trim();
  ok(out === want, `${t}: the server's headless loader reports VERSION ${out}`);
  const app = cp.execFileSync(process.execPath, ['-e', "console.log(require(process.argv[1]).appVersion().app)", path.join(t, 'desktop/scripts/game-files.js')], { encoding: 'utf8' }).trim();
  ok(app === appOf(want), `${t}: desktop appVersion() reports ${app}`);
};
writeOne(TREE, vfile, newSrc, NEWV);
if (rb) writeOne(rb.tree, rb.file, rb.text, RBV);
console.log(fails ? `\nFAIL (${fails})` : `\nPASS (written: ${NEWV}${rb ? ', rollback ' + RBV : ''}; nothing committed)`);
process.exit(fails ? 1 : 0);
