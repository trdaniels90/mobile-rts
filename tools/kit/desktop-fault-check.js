// Fail-closed check for a packaged private desktop app (Round 4): copies the unpacked app, breaks its private marker in
// several ways and confirms each broken copy refuses to start (exit code 2, "PRIVATE BUILD FAULT", no game window), while
// an untouched copy starts normally. RH_FAULT_CHECK=1 makes main.js skip the error box (which would wait for a click).
//   node tools/kit/desktop-fault-check.js <unpacked app dir> <exe name> <out dir>
// Linux twin only: it shows what main.js does with each broken package, not a Windows run.
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const [dir, exeName, out] = process.argv.slice(2);
if (!dir || !exeName || !out) { console.log('usage: node desktop-fault-check.js <unpacked dir> <exe name> <out dir>'); process.exit(2); }
const asar = require.resolve('@electron/asar/bin/asar.js', { paths: [path.join(__dirname, '../../desktop')] });
fs.mkdirSync(out, { recursive: true });
const work = path.join(out, 'work'); fs.rmSync(work, { recursive: true, force: true });
const R = [];
const CASES = [
  ['untouched copy starts', null, 'runs'],
  ['manifest missing', (a) => fs.rmSync(path.join(a, 'game/private-build.json')), 2],
  ['manifest not JSON', (a) => fs.writeFileSync(path.join(a, 'game/private-build.json'), '{oops'), 2],
  ['manifest without a label', (a) => fs.writeFileSync(path.join(a, 'game/private-build.json'), '{}'), 2],
  ['manifest names another build', (a) => { const f = path.join(a, 'game/private-build.json'), m = JSON.parse(fs.readFileSync(f)); m.label = 'other'; fs.writeFileSync(f, JSON.stringify(m)); }, 2],
  ['package not marked private', (a) => { const f = path.join(a, 'package.json'), m = JSON.parse(fs.readFileSync(f)); delete m.rhPrivate; fs.writeFileSync(f, JSON.stringify(m)); }, 2],
  ['package carries the public name', (a) => { const f = path.join(a, 'package.json'), m = JSON.parse(fs.readFileSync(f)); m.productName = 'Red Horizon'; fs.writeFileSync(f, JSON.stringify(m)); }, 2],
];
function run(exe) {
  return new Promise((res) => {
    const c = spawn(exe, ['--no-sandbox'], { env: Object.assign({}, process.env, { RH_FAULT_CHECK: '1' }) });
    let err = '', done = false;
    c.stderr.on('data', (d) => { err += d; });
    c.on('exit', (code) => { if (!done) { done = true; res({ code, err }); } });
    setTimeout(() => { if (!done) { done = true; c.kill('SIGKILL'); res({ code: 'runs', err }); } }, 15000);
  });
}
(async () => {
  for (const [name, breakIt, want] of CASES) {
    const copy = path.join(work, String(R.length)); fs.cpSync(dir, copy, { recursive: true });
    const pack = path.join(copy, 'resources/app.asar'), x = path.join(copy, 'x');
    execFileSync(process.execPath, [asar, 'extract', pack, x]);
    if (breakIt) breakIt(x);
    execFileSync(process.execPath, [asar, 'pack', x, pack]); fs.rmSync(x, { recursive: true });
    const r = await run(path.join(copy, exeName));
    const pass = r.code === want && (want === 'runs' ? !/PRIVATE BUILD FAULT/.test(r.err) : /PRIVATE BUILD FAULT/.test(r.err));
    const why = (/PRIVATE BUILD FAULT: (.*)/.exec(r.err) || [])[1];
    R.push({ name, pass, exit: r.code, why });
    console.log((pass ? 'PASS ' : 'FAIL ') + name + '  exit ' + r.code + (why ? '  (' + why + ')' : ''));
    fs.rmSync(copy, { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(out, 'fault-check.json'), JSON.stringify(R, null, 1));
  const all = R.every((r) => r.pass); console.log(all ? 'ALL PASS' : 'SOME FAILED', R.filter((r) => r.pass).length + '/' + R.length);
  process.exit(all ? 0 : 1);
})();
