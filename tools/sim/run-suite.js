#!/usr/bin/env node
// The regression runner (Phase 2.11): runs a named list of suites, each under the private-test safeguard
// (tools/sim/no-public.js, always applied through NODE_OPTIONS), and writes the evidence: one raw log per attempt, never
// overwritten (a second run of a suite is <name>.rerun1.log, then .rerun2.log...), and a summary generated from the exit codes
// and the logs alone (summary.json, every attempt ever made in that folder; summary.md, made again from it).
//
//   node tools/sim/run-suite.js <repo> --out <dir> [--list tools/sim/suites/release.txt]... [--only a,b] [--var W=<dir>]
//                               [--timeout-scale 1.5]
//
//   --list    suite list file(s) (default tools/sim/suites/release.txt): "name | timeout s | command", $R the repository,
//             $<NAME> from --var NAME=value (a variable the list uses and nobody gave stops the run before it starts).
//   --only    run just these (comma separated, in list order); a name already run in --out is a rerun: its earlier logs and
//             summary entries stay, the new attempt is added.
//   --out     the evidence folder (made if missing).
//   --env     K=V set for every suite (e.g. --env TEST_PORT=18502 for the online suites that take it); a list line may also start
//             with K=V words, set for that suite alone. Both are recorded with the attempt.
//   --netjail auto|ns|env|off   the second network layer (Phase 2.13, tools/sim/netjail.py), independent of no-public.js: every suite
//             runs inside it. ns: a network namespace with only a loopback (nothing leaves the machine; ports never clash with other
//             runs); env: proxy variables pointed at a refusing proxy only; auto (the default): ns where this machine allows it, else
//             env, else (no Python) off with a warning. ns or env asked for and not available: the run stops before it starts. off: the
//             in-process safeguard alone (recorded as such). The mode is decided once (netjail.py --probe) and every suite is started
//             with it explicitly, so a suite never silently gets less. Each jail's events go to <log base>.netjail.jsonl.
// Per attempt it records: suite, attempt number (0 = the initial run), exact commit (git rev-parse HEAD) and whether the tree
// had uncommitted changes, candidate version (src/version.js RELEASES[0].v), command and arguments, working directory,
// NODE_OPTIONS, start and end time, duration, exit code (or signal / timeout), pass and fail counts parsed from the log, the
// log's last verdict line, the safeguard's events (blocked = fatal, served locally, aborted), the netjail mode and what its proxy
// refused, and the log's SHA-256.
// Exit code: 0 when every attempt made in this invocation exited 0, else 1.
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');

const argv = process.argv.slice(2);
const repo = path.resolve(argv[0] || '.');
const opt = { lists: [], only: null, out: null, vars: {}, scale: 1, env: {}, netjail: 'auto' };
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--list') opt.lists.push(argv[++i]);
  else if (a === '--only') opt.only = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
  else if (a === '--out') opt.out = path.resolve(argv[++i]);
  else if (a === '--var') { const [k, ...v] = argv[++i].split('='); opt.vars[k] = v.join('='); }
  else if (a === '--timeout-scale') opt.scale = +argv[++i] || 1;
  else if (a === '--env') { const [k, ...v] = argv[++i].split('='); opt.env[k] = v.join('='); }
  else if (a === '--netjail') { opt.netjail = argv[++i]; if (!['auto', 'ns', 'env', 'off'].includes(opt.netjail)) { console.error('--netjail is auto, ns, env or off'); process.exit(2); } }
  else { console.error('unknown argument ' + a); process.exit(2); }
}
if (!opt.out) { console.error('usage: node tools/sim/run-suite.js <repo> --out <dir> [--list file]... [--only a,b] [--var K=V]'); process.exit(2); }
if (process.env.NO_PUBLIC_OFF) { console.error('NO_PUBLIC_OFF is set: the runner never runs without the safeguard'); process.exit(2); }
if (!opt.lists.length) opt.lists.push(path.join(repo, 'tools/sim/suites/release.txt'));

// ---- the second layer: tools/sim/netjail.py ----
const JAIL = path.join(repo, 'tools/sim/netjail.py');
const jail = { mode: 'off', python: null, why: null };
if (opt.netjail !== 'off') {
  const want = opt.netjail === 'auto' ? 'auto' : opt.netjail;
  for (const py of ['python3', 'python']) {
    const r = cp.spawnSync(py, [JAIL, '--probe', '--mode', want], { encoding: 'utf8' });
    if (r.error) continue;   // (no such program)
    let j = null; try { j = JSON.parse(r.stdout.trim().split('\n').pop()); } catch (_) {}
    if (r.status === 0 && j && j.mode) { jail.mode = j.mode; jail.python = py; jail.why = j.nsUnavailable; break; }
    if (want === 'auto') { jail.why = `${py}: ${(r.stderr || r.stdout || '').trim().slice(0, 200)}`; continue; }   // (e.g. a stub python)
    console.error(`--netjail ${opt.netjail}: ${(r.stderr || r.stdout || '').trim()}`); process.exit(2);
  }
  if (!jail.python) {
    if (opt.netjail !== 'auto') { console.error(`--netjail ${opt.netjail}: no Python to run ${JAIL}`); process.exit(2); }
    jail.why = jail.why || 'no Python found';
  }
}
console.log(jail.mode === 'off' ? `netjail: OFF (${opt.netjail === 'off' ? '--netjail off' : jail.why}): the in-process safeguard (no-public.js) is the only layer` :
  `netjail: mode ${jail.mode}${jail.mode === 'ns' ? ' (a network namespace: loopback and an in-namespace veth, no route out)' : ' (no namespace' + (jail.why ? ': ' + jail.why : ', as asked') + '; proxy variables only)'} for every suite`);
fs.mkdirSync(opt.out, { recursive: true });

// ---- the list ----
const suites = [];
for (const f of opt.lists) {
  for (const raw of fs.readFileSync(path.resolve(repo, f), 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [name, to, cmd] = line.split('|').map((s) => s.trim());
    if (!name || !cmd) { console.error('bad line in ' + f + ': ' + line); process.exit(2); }
    suites.push({ name, timeout: (+to || 1500) * opt.scale, cmd, list: f });
  }
}
let todo = suites;
if (opt.only) {
  const miss = opt.only.filter((n) => !suites.some((s) => s.name === n));
  if (miss.length) { console.error('not in the list: ' + miss.join(', ')); process.exit(2); }
  todo = suites.filter((s) => opt.only.includes(s.name));
}
const vars = Object.assign({ R: repo }, opt.vars);
const expand = (cmd) => cmd.replace(/\$([A-Z_][A-Z0-9_]*)/g, (m, k) => { if (vars[k] === undefined) throw new Error(`the list uses $${k}: give --var ${k}=<value>`); return vars[k]; });
for (const s of todo) {
  try { s.args = expand(s.cmd).split(/\s+/); } catch (e) { console.error(s.name + ': ' + e.message); process.exit(2); }
  s.env = Object.assign({}, opt.env);
  while (s.args.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(s.args[0])) { const [k, ...v] = s.args.shift().split('='); s.env[k] = v.join('='); }
  if (s.env.NO_PUBLIC_OFF) { console.error(s.name + ': NO_PUBLIC_OFF is not allowed'); process.exit(2); }
}

// ---- the candidate ----
const git = (a) => { try { return cp.execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim(); } catch (_) { return null; } };
function candidate() {
  const commit = git(['rev-parse', 'HEAD']), branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  const dirty = (git(['status', '--porcelain', '--untracked-files=no']) || '').split('\n').filter(Boolean);
  let version = null;
  try { const m = /RELEASES\s*=\s*\[\s*\{\s*v:\s*'([^']+)'/.exec(fs.readFileSync(path.join(repo, 'src/version.js'), 'utf8')); version = m && m[1]; } catch (_) {}
  return { commit, branch, dirty: dirty.length, dirtyFiles: dirty.slice(0, 20), version };
}

// ---- reading a log ----
function counts(text) {
  const L = text.split('\n');
  // 1 a total the suite prints itself ("137 passed, 0 failed"), the last one
  // (", 3 skipped" after it: checks that could not be judged, reported apart and never counted as passes; Phase 2.12)
  for (let i = L.length - 1; i >= 0; i--) { const m = /(\d+)\s+passed,\s*(\d+)\s+failed(?:,\s*(\d+)\s+skipped)?/i.exec(L[i]); if (m) return { passed: +m[1], failed: +m[2], skipped: m[3] === undefined ? null : +m[3], from: 'total line' }; }
  // 2 one line per check: "ok   ..." / "BAD  ..." (also indented)
  const ok = L.filter((l) => /^\s*ok\b/.test(l)).length, badN = L.filter((l) => /^\s*(BAD|FAIL:|FAILED\b)/.test(l)).length;
  if (ok || badN) return { passed: ok, failed: badN, from: 'ok/BAD lines' };
  // 3 "PASS ..." / "FAIL ..." per check (more than the final verdict)
  const p = L.filter((l) => /^PASS\b./.test(l)).length, f = L.filter((l) => /^FAIL\b./.test(l)).length;
  if (p + f > 1) return { passed: p, failed: f, from: 'PASS/FAIL lines' };
  return { passed: null, failed: null, from: 'none printed' };
}
function verdict(text) {
  const L = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = L.length - 1; i >= 0; i--) if (/^(PASS|FAIL|ALL PASS|all passed|ERROR)\b/i.test(L[i])) return L[i].slice(0, 200);
  return null;
}
function guardEvents(file) {
  const out = { fatal: 0, local: 0, aborted: 0, fatalUrls: [] };
  if (!fs.existsSync(file)) return out;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l) continue;
    let e; try { e = JSON.parse(l); } catch (_) { continue; }
    if (e.fatal) { out.fatal++; if (out.fatalUrls.length < 5 && !out.fatalUrls.includes(e.url)) out.fatalUrls.push(e.url); }
    else if (/realtime$/.test(e.kind)) out.local++;
    else out.aborted++;
  }
  return out;
}

function jailEvents(file) {
  const out = { mode: jail.mode, confirmed: null, refused: 0, hosts: [] };
  if (jail.mode === 'off' || !fs.existsSync(file)) return out;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l) continue;
    let e; try { e = JSON.parse(l); } catch (_) { continue; }
    if (e.kind === 'netjail') { out.mode = e.mode; out.confirmed = true; }
    else if (e.kind === 'refused') { out.refused++; if (out.hosts.length < 8 && !out.hosts.includes(e.host)) out.hosts.push(e.host); }
  }
  return out;
}

// ---- the evidence ----
const sumFile = path.join(opt.out, 'summary.json');
const summary = fs.existsSync(sumFile) ? JSON.parse(fs.readFileSync(sumFile, 'utf8')) : { runner: 'tools/sim/run-suite.js', attempts: [] };
function freeName(name) {
  const prev = summary.attempts.filter((a) => a.suite === name).length;
  for (let n = prev; ; n++) {
    const base = n === 0 ? name : `${name}.rerun${n}`;
    if (!fs.existsSync(path.join(opt.out, base + '.log'))) return { attempt: n, base };
  }
}
function writeMd() {
  const A = summary.attempts, by = new Map();
  for (const a of A) { if (!by.has(a.suite)) by.set(a.suite, []); by.get(a.suite).push(a); }
  const res = (a) => (a.exit === 0 ? 'PASS' : 'FAIL') + ` (exit ${a.exit === null ? a.signal || 'none' : a.exit}${a.timedOut ? ', timed out' : ''})`;
  const cnt = (a) => (a.passed === null ? 'n/a' : `${a.passed} passed / ${a.failed} failed${a.skipped ? ' / ' + a.skipped + ' skipped' : ''}`);
  const commits = [...new Set(A.map((a) => a.commit + (a.dirty ? ' +' + a.dirty + ' uncommitted' : '')))], versions = [...new Set(A.map((a) => a.version))];
  const lines = [`# Regression summary`, ``, `Generated by tools/sim/run-suite.js from the exit codes and logs in this folder (${new Date().toISOString()}). Nothing here is typed by hand.`, ``,
    `- Commit(s): ${commits.join(', ')}`, `- Candidate version(s): ${versions.join(', ')}`, `- Safeguard: tools/sim/no-public.js (NODE_OPTIONS --require) on every attempt`,
    `- Second layer (tools/sim/netjail.py): ${[...new Set(A.map((a) => (a.netjail ? a.netjail.mode : 'off (before Phase 2.13)')))].join(', ')}`, ``,
    `| Suite | Initial result | Initial counts | Initial time | Reruns | Final |`, `|---|---|---|---|---|---|`];
  let initialPass = 0, finalPass = 0;
  for (const [name, L] of by) {
    const first = L[0], last = L[L.length - 1];
    if (first.exit === 0) initialPass++;
    if (last.exit === 0) finalPass++;
    const reruns = L.slice(1).map((a) => `#${a.attempt}: ${res(a)}, ${cnt(a)}, ${a.durationS} s`).join('<br>') || 'none';
    lines.push(`| ${name} | ${res(first)} | ${cnt(first)} | ${first.durationS} s | ${reruns} | ${res(last)} |`);
  }
  lines.push('', `Initial results: ${initialPass} of ${by.size} passed. After reruns: ${finalPass} of ${by.size}.`, '', '## Every attempt', '',
    '| Suite | Attempt | Commit | Version | Command | Start (UTC) | Duration | Exit | Counts (source) | Verdict line | Safeguard (blocked / local realtime / aborted http) | Netjail (mode, refused) | Log | SHA-256 |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const a of A) lines.push(`| ${a.suite} | ${a.attempt} | ${a.commit.slice(0, 12)}${a.dirty ? ' (+' + a.dirty + ')' : ''} | ${a.version} | \`${Object.entries(a.env || {}).map(([k, v]) => k + '=' + v + ' ').join('')}${a.command.join(' ')}\` | ${a.start} | ${a.durationS} s | ${a.exit === null ? a.signal : a.exit}${a.timedOut ? ' (timeout)' : ''} | ${cnt(a)} (${a.countsFrom}) | ${(a.verdict || '').replace(/\|/g, '/')} | ${a.guard.fatal} / ${a.guard.local} / ${a.guard.aborted} | ${a.netjail ? a.netjail.mode + (a.netjail.mode !== 'off' && !a.netjail.confirmed ? ' (NOT started)' : '') + ', ' + a.netjail.refused + (a.netjail.hosts.length ? ' (' + a.netjail.hosts.join(' ') + ')' : '') : 'n/a'} | ${path.basename(a.log)} | ${a.sha256.slice(0, 16)} |`);
  fs.writeFileSync(path.join(opt.out, 'summary.md'), lines.join('\n') + '\n');
}

(async () => {
  let anyBad = false;
  const pre = path.join(repo, 'tools/sim/no-public.js');
  if (!fs.existsSync(pre)) { console.error('no ' + pre); process.exit(2); }
  for (const s of todo) {
    const C = candidate(), { attempt, base } = freeName(s.name);
    const log = path.join(opt.out, base + '.log'), guardLog = path.join(opt.out, base + '.no-public.jsonl'), jailLog = path.join(opt.out, base + '.netjail.jsonl');
    const nodeOptions = [`--require ${pre}`, process.env.NODE_OPTIONS || ''].join(' ').trim();
    const env = Object.assign({}, process.env, s.env, { NODE_OPTIONS: nodeOptions, NO_PUBLIC_LOG: guardLog });
    const t0 = Date.now(), start = new Date(t0).toISOString();
    process.stdout.write(`${start} ${s.name}${attempt ? ' (rerun ' + attempt + ')' : ''}: ${s.args.join(' ')} ... `);
    const fd = fs.openSync(log, 'wx');   // (wx: never overwrite)
    const header = `# run-suite: ${s.name} attempt ${attempt}\n# commit ${C.commit} (${C.branch})${C.dirty ? ' with ' + C.dirty + ' uncommitted change(s): ' + C.dirtyFiles.join(', ') : ''}\n# version ${C.version}\n# cwd ${repo}\n# NODE_OPTIONS ${nodeOptions}\n# env ${JSON.stringify(s.env)}\n# command ${s.args.join(' ')}\n# netjail ${jail.mode}${jail.mode === 'off' ? ' (' + (jail.why || '--netjail off') + ')' : ' (' + JAIL + ')'}\n# start ${start}, timeout ${s.timeout} s\n`;
    fs.writeSync(fd, header);
    const r = await new Promise((res) => {
      const argv = jail.mode === 'off' ? s.args : [jail.python, JAIL, '--mode', jail.mode, '--log', jailLog, '--', ...s.args];
      const ch = cp.spawn(argv[0], argv.slice(1), { cwd: repo, env, stdio: ['ignore', fd, fd] });
      let timedOut = false;
      const t = setTimeout(() => { timedOut = true; ch.kill('SIGTERM'); setTimeout(() => ch.kill('SIGKILL'), 10000); }, s.timeout * 1000);
      ch.on('exit', (code, signal) => { clearTimeout(t); res({ code, signal, timedOut }); });
      ch.on('error', (e) => { clearTimeout(t); fs.writeSync(fd, '\n# spawn error ' + e.message + '\n'); res({ code: null, signal: 'spawn-error', timedOut }); });
    });
    const t1 = Date.now();
    fs.writeSync(fd, `\n# end ${new Date(t1).toISOString()}, exit ${r.code} signal ${r.signal}${r.timedOut ? ' TIMED OUT' : ''}\n`);
    fs.closeSync(fd);
    const text = fs.readFileSync(log, 'utf8'), c = counts(text), g = guardEvents(guardLog), nj = jailEvents(jailLog);
    const a = { suite: s.name, attempt, commit: C.commit, branch: C.branch, dirty: C.dirty, version: C.version, command: s.args, env: s.env, cwd: repo, nodeOptions,
      start, end: new Date(t1).toISOString(), durationS: Math.round((t1 - t0) / 100) / 10, exit: r.code, signal: r.signal, timedOut: r.timedOut,
      passed: c.passed, failed: c.failed, skipped: c.skipped === undefined ? null : c.skipped, countsFrom: c.from, verdict: verdict(text), guard: g, netjail: nj, log, sha256: crypto.createHash('sha256').update(text).digest('hex') };
    summary.attempts.push(a);
    fs.writeFileSync(sumFile, JSON.stringify(summary, null, 1));
    writeMd();
    if (r.code !== 0) anyBad = true;
    console.log(`${r.code === 0 ? 'PASS' : 'FAIL'} exit ${r.code}${r.timedOut ? ' (timed out)' : ''}, ${a.durationS} s, ${c.passed === null ? 'no counts' : c.passed + ' passed / ' + c.failed + ' failed' + (c.skipped ? ' / ' + c.skipped + ' skipped' : '')}${g.fatal ? ', ' + g.fatal + ' blocked public attempts' : ''}${nj.refused ? ', ' + nj.refused + ' refused by the netjail proxy' : ''}`);
  }
  writeMd();
  console.log(`summary: ${path.join(opt.out, 'summary.md')}`);
  process.exit(anyBad ? 1 : 0);
})();
