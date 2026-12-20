#!/usr/bin/env python3
"""Unpack and check one version's release artifacts (made by tools/sim/release-artifacts.py):
   python3 assemble-artifacts.py <artifacts folder> <label>-<VERSION> <destination>
Unzips RedHorizon-<label>-<VERSION>-web*.zip (the web copy, in web/) and -builds*.zip (owner.html, diag.html, desktop/, the server
tarball, the manifests), checks every file against web-MANIFEST.sha256 and MANIFEST.sha256, then rebuilds desktop/game from the web
copy as desktop-game-MANIFEST.sha256 lists it (those files are byte-identical to the web copy's, so they travel once) and checks those
hashes too. The result: <destination>/web (the site), owner.html and diag.html (publish with web/'s asset folders beside them),
desktop/ (the app folder CI builds the installer from) and server-*.tar.gz (the image's /app). Ends PASS or FAIL."""
import hashlib, pathlib, shutil, sys, zipfile
if len(sys.argv) != 4: sys.exit(__doc__)
Z, name, dst = pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3])
dst.mkdir(parents=True, exist_ok=True)
for z in sorted(Z.glob(f'RedHorizon-{name}-*.zip')):
    with zipfile.ZipFile(z) as f: f.extractall(dst)
sha = lambda p: hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
bad = []
def check(manifest, base):
    n = 0
    for line in (dst / manifest).read_text().splitlines():
        h, f = line.split('  ', 1); p = base / f; n += 1
        if not p.is_file() or sha(p) != h: bad.append(str(p))
    return n
n1 = check('web-MANIFEST.sha256', dst / 'web')
n2 = check('MANIFEST.sha256', dst)
g = dst / 'desktop' / 'game'
for line in (dst / 'desktop-game-MANIFEST.sha256').read_text().splitlines():
    h, f = line.split('  ', 1); (g / f).parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(dst / 'web' / f, g / f)
n3 = check('desktop-game-MANIFEST.sha256', g)
print(f'web copy {n1} files, artifact files {n2}, desktop/game {n3} files rebuilt from the web copy')
print('FAIL: ' + ', '.join(bad[:10]) if bad else 'PASS')
sys.exit(1 if bad else 0)
