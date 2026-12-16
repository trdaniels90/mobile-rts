# Diagnostics builds of earlier commits with today's frame benchmark, for the "Compare builds" run (diag.js DiagZoom.compare).
#   python3 tools/sim/bench-versions.py <out dir> <id>=<commit> [<id>=<commit> ...] [--current <id>]
# Each commit is taken whole (git archive) into a scratch folder; only the benchmark is brought up to date there:
#   - src/diag.js from the working tree (the benchmark itself);
#   - ui.js: __ps.dpr, __ps.field and __ps.holdRes (the resolution held while measuring), when the commit lacks them;
#   - save.js: SaveGame.revive exported, when it is not;
#   - gl.js: its own steps (the lighter light, the HD frame's step down) held with holdRes (R.held), when not.
# Nothing that draws is changed. Each is built with its own scripts/build-single-file.py --diag to <out>/v-<id>.html.
# --current <id>: the working tree's own build, which the caller builds as <out>/index.html, listed under that id.
# --variant <id>=<a,b>: that build again with gl.js R.opt switches a and b off (?off=), to measure one change at a time.
# Writes <out>/bench/versions.json: [{ id, file, commit, patched }].
import json, os, re, subprocess, sys, tempfile, pathlib

repo = pathlib.Path(__file__).resolve().parent.parent.parent
args = [a for a in sys.argv[1:]]
out = pathlib.Path(args.pop(0)).resolve()
cur = None
if '--current' in args:
    i = args.index('--current'); cur = args[i + 1]; del args[i:i + 2]
variants = []   # (--variant <id>=<a,b>: the current build again with those gl.js R.opt switches off: one change at a time)
while '--variant' in args:
    i = args.index('--variant'); vid, offs = args[i + 1].split('=', 1); variants.append((vid, offs.split(','))); del args[i:i + 2]
(out / 'bench').mkdir(parents=True, exist_ok=True)
diag = (repo / 'src' / 'diag.js').read_text()
vers = []


def patch_ui(s):
    done = []
    if 'resHeld' not in s:
        a = '  function autoRes(now, running) {\n    const gap = now - autoPrev; autoPrev = now;\n'
        assert s.count(a) == 1, 'autoRes not found'
        s = s.replace(a, '  let resHeld = false, resPrev = 0;   // (benchmark patch)\n' + a + '    if (resHeld) return;\n')
        done.append('holdRes')
    add = []
    if 'get dpr()' not in s: add.append('get dpr() { return DPR; }')
    if 'get field()' not in s: add.append('get field() { return { W, H }; }')
    if 'holdRes:' not in s:
        add.append('holdRes: (on) => { on = !!on; if (on === resHeld) return; autoT0 = 0; ' + GLHOLD + ' if (on) { resPrev = dprStep; resHeld = true; if (dprStep !== 0) { dprStep = 0; layout(); } } else { resHeld = false; if (dprStep !== resPrev) { dprStep = resPrev; layout(); } } }, get resHeld() { return resHeld; }')
    elif 'GLR.held = true' not in s:   # (holdRes without gl.js's own steps held: 75e9616 and before)
        a = 'holdRes: (on) => { on = !!on; if (on === resHeld) return; autoT0 = 0;'
        assert s.count(a) == 1, 'holdRes not found'
        s = s.replace(a, a + ' ' + GLHOLD); done.append('holdRes light')
    if 'let resLite' not in s and 'resLite = false' not in s:
        s = s.replace('  let resHeld = false, resPrev = 0', '  let resLite = false;   // (benchmark patch)\n  let resHeld = false, resPrev = 0', 1)
    if add:
        a = '  window.__ps = { '
        assert s.count(a) == 1, '__ps not found'
        s = s.replace(a, a + ', '.join(add) + ', ')
        done.append('__ps ' + str(len(add)))
    return s, done


GLHOLD = "if (typeof GLR === 'object' && GLR) { if (on) { resLite = GLR.lite; GLR.lite = false; GLR.held = true; } else { GLR.held = false; GLR.lite = resLite; } }"


def patch_gl(s):
    # gl.js's own steps (the lighter light, the HD frame's step down) held while the benchmark measures (R.held)
    if 'R.held' in s: return s, []
    a, b = '    if (liteQ || gap > 250) return;', '    if (RS === 1 || liteQ) return;'
    assert s.count(a) == 1 and s.count(b) == 1, 'gl.js steps not found'
    return s.replace(a, '    if (liteQ || R.held || gap > 250) return;').replace(b, '    if (RS === 1 || liteQ || R.held) return;'), ['light held']


def patch_save(s):
    if re.search(r'thaw, adopt, revive', s): return s, []
    a = 'thaw, adopt, '
    assert s.count(a) == 1, 'save.js export not found'
    return s.replace(a, 'thaw, adopt, revive, '), ['revive']


for a in args:
    vid, ref = a.split('=', 1)
    commit = subprocess.check_output(['git', '-C', str(repo), 'rev-parse', '--short', ref], text=True).strip()
    with tempfile.TemporaryDirectory() as td:
        arch = subprocess.run(['git', '-C', str(repo), 'archive', commit], check=True, capture_output=True).stdout
        subprocess.run(['tar', '-x', '-C', td], input=arch, check=True)
        t = pathlib.Path(td)
        (t / 'src' / 'diag.js').write_text(diag)
        ui, d1 = patch_ui((t / 'src' / 'ui.js').read_text()); (t / 'src' / 'ui.js').write_text(ui)
        sv, d2 = patch_save((t / 'src' / 'save.js').read_text()); (t / 'src' / 'save.js').write_text(sv)
        gs, d3 = patch_gl((t / 'src' / 'gl.js').read_text()); (t / 'src' / 'gl.js').write_text(gs); d2 = d2 + d3
        f = f'v-{vid}.html'
        subprocess.run([sys.executable, str(t / 'scripts' / 'build-single-file.py'), str(out / f), '--diag'], check=True, cwd=td)
        for js in (t / 'src').glob('*.js'):
            subprocess.run(['node', '--check', str(js)], check=True)
        vers.append({'id': vid, 'file': f, 'commit': commit, 'patched': ['diag.js'] + d1 + d2})
        print(vid, commit, 'patched:', ', '.join(['diag.js'] + d1 + d2))
if cur:
    commit = subprocess.check_output(['git', '-C', str(repo), 'rev-parse', '--short', 'HEAD'], text=True).strip()
    dirty = subprocess.run(['git', '-C', str(repo), 'diff', '--quiet', 'HEAD', '--', 'src'], cwd=repo).returncode != 0
    vers.append({'id': cur, 'file': 'index.html', 'commit': commit + ('+changes' if dirty else ''), 'patched': []})
    for vid, offs in variants:
        vers.append({'id': vid, 'file': 'index.html', 'commit': commit + ('+changes' if dirty else ''), 'patched': [], 'off': offs})
(out / 'bench' / 'versions.json').write_text(json.dumps(vers, indent=1))
print('wrote', out / 'bench' / 'versions.json')
