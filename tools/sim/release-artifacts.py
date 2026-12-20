#!/usr/bin/env python3
"""Release artifacts, built for real from one tree (Phase 2.12): python3 tools/sim/release-artifacts.py <tree> <label> <outdir> [--port 18699]

From <tree> (its working files, so a scratch rollback copy with an edited src/version.js works), into <outdir>/<label>-<VERSION>/:
  web/          not copied: the web copy is every tracked file GitHub Pages serves for the game (all tracked files except art/ plans/
                tools/ docs/ desktop/ server/ supabase/ scripts/ ts/ .github/ .claude/, root *.md, Dockerfile, fly.toml, .dockerignore,
                .gitignore), zipped straight from the tree; web-MANIFEST.sha256 lists each file
  owner.html    the owner's single-file build (scripts/build-single-file.py), diag.html the diagnostics build (--diag)
  desktop/      the desktop app folder as CI builds the installer from it: desktop/scripts/prep.js run in the tree (desktop/game and the
                app version in desktop/package.json; both put back afterwards); the app's own files are kept here, desktop/game is
                listed in desktop-game-MANIFEST.sha256 and every one of its files is checked to be byte-identical to the web copy's file
                at the same path (so the web copy's zip carries those bytes once: assemble-artifacts.py rebuilds the folder and checks
                every hash)
  server/       exactly what the Dockerfile copies (server/package.json, server/package-lock.json, src/ less .dockerignore's
                exclusions, server/*.js) plus `npm ci --omit=dev` as the image runs it; started (node server/server.js) and asked its
                version; server-<label>-<VERSION>.tar.gz (sorted, fixed times and owner: reproducible)
  MANIFEST.sha256   SHA-256 of every artifact file; then <outdir>/artifacts/: the zips, each part under 19 MB (files never split),
                with ZIPS.sha256. Never touches git history; prints one line per check and ends PASS or FAIL.
"""
import hashlib, json, os, pathlib, re, shutil, subprocess, sys, tarfile, time, urllib.request, zipfile

args = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith('--') and sys.argv[i - 1] != '--port']
if len(args) != 3: sys.exit(__doc__)
tree, label, outdir = pathlib.Path(args[0]).resolve(), args[1], pathlib.Path(args[2]).resolve()
port = int(next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == '--port'), '18699'))
PART = 18_500_000   # raw bytes per zip part (a part's zip is never larger than its files plus headers: under 19 MB)
fails = []
def ok(c, m):
    print(('ok   ' if c else 'FAIL ') + m, flush=True)
    if not c: fails.append(m)
def sha(p): h = hashlib.sha256(); h.update(pathlib.Path(p).read_bytes()); return h.hexdigest()
def git(*a): return subprocess.run(['git', '-C', str(tree), *a], capture_output=True, text=True, check=True).stdout
ver = re.search(r"v:\s*'([\d.]+)'", (tree / 'src/version.js').read_text()).group(1)
commit = git('rev-parse', 'HEAD').strip()
changed = git('status', '--porcelain', '--untracked-files=no').strip()
A = outdir / f'{label}-{ver}'
if A.exists(): shutil.rmtree(A)
A.mkdir(parents=True)
(outdir / 'artifacts').mkdir(exist_ok=True)
info = {'label': label, 'version': ver, 'tree': str(tree), 'commit': commit, 'changed_from_commit': changed.splitlines(), 'built': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
print(f'{label}: VERSION {ver}, commit {commit}; changed from that commit: {changed or "nothing"}')

# ---- the web copy ----
EXCL = re.compile(r'^(art|plans|tools|docs|desktop|server|supabase|scripts|ts|\.github|\.claude)/|^[^/]*\.md$|^(Dockerfile|fly\.toml|\.dockerignore|\.gitignore)$')
web = sorted(f for f in git('ls-files', '-z').split('\0') if f and not EXCL.search(f))
missing = [f for f in web if not (tree / f).is_file()]
ok(not missing, f'web copy: {len(web)} tracked files, all present in the tree' + (f': missing {missing[:5]}' if missing else ''))
web = [f for f in web if f not in missing]
webh = {f: sha(tree / f) for f in web}
(A / 'web-MANIFEST.sha256').write_text(''.join(f'{webh[f]}  {f}\n' for f in web))
info['web'] = {'files': len(web), 'bytes': sum((tree / f).stat().st_size for f in web)}

# ---- the single-file builds ----
for name, extra in [('owner.html', []), ('diag.html', ['--diag'])]:
    subprocess.run(['python3', '-W', 'ignore', str(tree / 'scripts/build-single-file.py'), str(A / name), *extra], check=True, capture_output=True)
    s = (A / name).read_text()
    b = json.loads(re.search(r'window\.RH_BUILD = (\{.*?\});', s).group(1))
    v = re.search(r"v:\s*'([\d.]+)'", s).group(1)
    ok(v == ver and b['diag'] == bool(extra), f'{name}: {len(s.encode())} bytes, first RELEASES entry {v}, RH_BUILD {json.dumps(b)}')

# ---- the desktop copy ----
dk = tree / 'desktop'; pj = (dk / 'package.json').read_bytes()
try:
    out = subprocess.run(['node', str(dk / 'scripts/prep.js')], cwd=str(dk), capture_output=True, text=True, check=True).stdout.strip()
    appv = json.loads((dk / 'package.json').read_text())['version']
    D = A / 'desktop'; D.mkdir()
    for f in git('ls-files', '-z', 'desktop').split('\0'):
        if f and not f.startswith('desktop/game/'):
            (D / f[8:]).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(tree / f, D / f[8:])
    gm = sorted(str(p.relative_to(dk / 'game')) for p in (dk / 'game').rglob('*') if p.is_file())
    gh = {f: sha(dk / 'game' / f) for f in gm}
    (A / 'desktop-game-MANIFEST.sha256').write_text(''.join(f'{gh[f]}  {f}\n' for f in gm))
    notweb = [f for f in gm if webh.get(f) != gh[f]]
    ok(not notweb, f'desktop prep ("{out}"): app version {appv}, desktop/game {len(gm)} files, every one byte-identical to the web copy' + (f'; NOT: {notweb[:5]}' if notweb else ''))
    info['desktop'] = {'appVersion': appv, 'gameFiles': len(gm), 'notInWebCopy': notweb}
finally:
    shutil.rmtree(dk / 'game', ignore_errors=True); (dk / 'package.json').write_bytes(pj)
ok(not git('status', '--porcelain', '--', 'desktop').strip(), 'desktop/ put back as it was (game/ removed, package.json restored)')

# ---- the server (the Dockerfile's files) ----
S = A / 'server-app'; (S / 'server').mkdir(parents=True)
dign = [l.strip() for l in (tree / '.dockerignore').read_text().splitlines() if l.strip() and not l.startswith('#')]
excl = {l for l in dign if l.startswith('src/')}
for f in ['server/package.json', 'server/package-lock.json']: shutil.copy2(tree / f, S / f)
for p in sorted((tree / 'src').rglob('*')):
    r = str(p.relative_to(tree))
    if p.is_file() and r not in excl: (S / r).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(p, S / r)
for p in sorted((tree / 'server').glob('*.js')): shutil.copy2(p, S / 'server' / p.name)
print(f'     server: .dockerignore leaves out {sorted(excl)}')
npm = subprocess.run(['npm', 'ci', '--omit=dev', '--no-audit', '--no-fund'], cwd=str(S / 'server'), capture_output=True, text=True)
ok(npm.returncode == 0, 'server: npm ci --omit=dev (as the image does): ' + (npm.stdout.strip().splitlines() or [''])[-1] + npm.stderr.strip()[-300:])
env = dict(os.environ, PORT=str(port), SUPABASE_URL='http://127.0.0.1:9/', SERVER_TOKEN='', REPLAY_STORE='mem')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=str(S), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
health = None
for _ in range(120):
    try: health = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/', timeout=2).read()); break
    except Exception: time.sleep(0.5)
srv.terminate(); first = srv.communicate(timeout=20)[0].strip().splitlines()[:2]
ok(bool(health) and health.get('version') == ver, f'server: started from the artifact\'s own files, health {json.dumps(health)}; log "{" / ".join(first)}"')
info['server'] = {'health': health, 'excludedByDockerignore': sorted(excl)}
tgz = A / f'server-{label}-{ver}.tar.gz'
def norm(t): t.uid = t.gid = 0; t.uname = t.gname = 'root'; t.mtime = 0; return t
import gzip, io
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode='w', format=tarfile.PAX_FORMAT) as tf:
    for p in sorted(S.rglob('*')): tf.add(p, arcname='app/' + str(p.relative_to(S)), recursive=False, filter=norm)
tgz.write_bytes(gzip.compress(buf.getvalue(), mtime=0))
shutil.rmtree(S)

# ---- manifest and zips ----
(A / 'BUILD-INFO.json').write_text(json.dumps(info, indent=1) + '\n')
files = sorted(p for p in A.rglob('*') if p.is_file() and p.name != 'MANIFEST.sha256')
(A / 'MANIFEST.sha256').write_text(''.join(f'{sha(p)}  {p.relative_to(A)}\n' for p in files))
Z = outdir / 'artifacts'
def zips(name, items):   # items: (path on disk, name in zip); parts under the limit, files whole
    parts, cur, size = [], [], 0
    for it in items:
        s = pathlib.Path(it[0]).stat().st_size
        if cur and size + s > PART: parts.append(cur); cur, size = [], 0
        cur.append(it); size += s
    if cur: parts.append(cur)
    out = []
    for i, part in enumerate(parts, 1):
        zp = Z / (f'{name}.part{i:02d}of{len(parts):02d}.zip' if len(parts) > 1 else f'{name}.zip')
        with zipfile.ZipFile(zp, 'w') as z:
            for src, arc in part:
                comp = zipfile.ZIP_STORED if re.search(r'\.(webp|png|jpg|jpeg|woff2|gz|etc|mp3|ogg)$', arc) else zipfile.ZIP_DEFLATED
                zi = zipfile.ZipInfo(arc, date_time=(2026, 1, 1, 0, 0, 0)); zi.compress_type = comp; zi.external_attr = 0o644 << 16
                z.writestr(zi, pathlib.Path(src).read_bytes())
        out.append(zp)
    return out
for old in Z.glob(f'RedHorizon-{label}-{ver}-*.zip'): old.unlink()   # (a rebuild replaces this version's zips)
made = zips(f'RedHorizon-{label}-{ver}-web', [(tree / f, f'web/{f}') for f in web])
made += zips(f'RedHorizon-{label}-{ver}-builds', [(p, str(p.relative_to(A))) for p in sorted(A.rglob('*')) if p.is_file()])
big = [p for p in made if p.stat().st_size >= 19_000_000]
ok(not big, f'{len(made)} zip(s), each under 19 MB, {sum(p.stat().st_size for p in made)} bytes in all' + (f': too big {[(p.name, p.stat().st_size) for p in big]}' if big else ''))
(Z / 'ZIPS.sha256').write_text(''.join(f'{sha(p)}  {p.name}  ({p.stat().st_size} bytes)\n' for p in sorted(Z.glob('*.zip'))))
shutil.copy2(pathlib.Path(__file__).with_name('assemble-artifacts.py'), Z / 'assemble-artifacts.py')
print('FAIL (%d)' % len(fails) if fails else 'PASS')
sys.exit(1 if fails else 0)
