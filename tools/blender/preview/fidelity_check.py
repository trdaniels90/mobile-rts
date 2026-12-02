"""In-game image quality of a pre-rendered vehicle against its own masters (Red Horizon vehicle standard, "In-game image
quality" in docs/vehicle-art-template.md). Reads a fidelity.js run (rows.json and one screenshot crop per configuration),
puts the masters together at the same facing (vehicle_compose.py), sizes them to the crop's screen px a game px (Lanczos:
the ideal picture at that size), finds the vehicle in the crop and measures:
  kept: fine contrast inside the vehicle (Laplacian spread, the silhouette's edge left out), game / ideal (1.0 = all of it;
        over 1 = harder than the ideal: blocks or ringing);
  diff: mean colour difference inside the vehicle (light and night change it; a jump means the picture changed).
Writes metrics.json and pair-<id>.png (ideal | in game, same size) into the run.
    python3 tools/blender/preview/fidelity_check.py <repo> <run dir> [--type mtank] [--face 2.35]
    python3 tools/blender/preview/fidelity_check.py <repo> <run dir> --check     # against tools/blender/reference/<type>/
--check (the regression reference: node tools/blender/preview/fidelity.js <run> regress first): exits 1 when any
configuration keeps over 0.05 less detail than the reference, or its diff grows by over 6; also when the vehicle's sheets
are not the approved ones (manifest hash). --update writes the reference (only after the owner approves a change)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from vehicle_compose import compose, manifest

args = sys.argv[1:]
repo, run = args[0], args[1]
opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d
typ = opt('--type', 'mtank'); face = float(opt('--face', 2.35))
LOAD = '--load' in args   # (the Ore Truck loaded, fidelity.js VLOAD=1000: its own baseline, fidelity-loaded.json)
ref = compose(repo, typ, face=face, load=LOAD)
R = ref.info['R']
rows = {r['id']: r for r in json.load(open(os.path.join(run, 'rows.json')))}
lum = lambda a: a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114


def lapstd(L, m):
    k = np.zeros_like(L); k[1:-1, 1:-1] = 4 * L[1:-1, 1:-1] - L[:-2, 1:-1] - L[2:, 1:-1] - L[1:-1, :-2] - L[1:-1, 2:]
    return float(k[m].std())


res = {}
for id_, r in rows.items():
    shot = Image.open(os.path.join(run, id_ + '.png')).convert('RGB'); s = r['screenPxPerGamePx'] / R
    rr = ref.resize((max(1, round(ref.width * s)), max(1, round(ref.height * s))), Image.LANCZOS)
    A = lum(np.asarray(shot, np.float32)); B = lum(np.asarray(rr.convert('RGB'), np.float32)); M = np.asarray(rr.getchannel('A')) > 250
    inner = M.copy()
    for _ in range(2): inner[1:-1, 1:-1] &= inner[:-2, 1:-1] & inner[2:, 1:-1] & inner[1:-1, :-2] & inner[1:-1, 2:]
    H, W = B.shape; best = None
    for y in range(0, A.shape[0] - H + 1):   # where the vehicle is in the crop (least difference)
        for x in range(0, A.shape[1] - W + 1):
            d = float(np.abs(A[y:y + H, x:x + W] - B)[M].mean())
            if best is None or d < best[0]: best = (d, x, y)
    d, x, y = best; Ac = A[y:y + H, x:x + W]
    lg, li = lapstd(Ac, inner), lapstd(B, inner)
    res[id_] = dict(kept=round(lg / max(1e-6, li), 3), diff=round(d, 1), scale=round(s, 3), level=r.get('level'), frameRS=r.get('frameRS'), night=r.get('night', 0))
    g = shot.crop((x - 6, y - 6, x + W + 6, y + H + 6)); bg = Image.new('RGB', g.size, (40, 44, 36)); bg.paste(rr, (6, 6), rr)
    k = max(1, round(360 / g.width)); pair = Image.new('RGB', (g.width * 2 * k + 8, g.height * k + 26), (16, 16, 16))
    pair.paste(bg.resize((g.width * k, g.height * k), Image.NEAREST), (0, 26)); pair.paste(g.resize((g.width * k, g.height * k), Image.NEAREST), (g.width * k + 8, 26))
    dr = ImageDraw.Draw(pair); dr.text((4, 6), 'masters, same size', fill=(230, 230, 230)); dr.text((g.width * k + 12, 6), 'in game: ' + id_, fill=(230, 230, 230))
    pair.save(os.path.join(run, 'pair-' + id_ + '.png'))
    print('%-28s kept %3d%%  diff %5.1f  (%.2f screen px a game px, frames at %s, frame %s)' % (id_, res[id_]['kept'] * 100, d, s * R, r.get('level'), r.get('frameRS')))
json.dump(res, open(os.path.join(run, 'metrics.json'), 'w'), indent=1)

refdir = os.path.join(repo, 'tools', 'blender', 'reference', typ)
man = manifest(repo, typ)
if '--update' in args:
    os.makedirs(refdir, exist_ok=True)
    json.dump({'sheets_hash': man['hash'], 'face': face, 'configs': res}, open(os.path.join(refdir, 'fidelity-loaded.json' if LOAD else 'fidelity.json'), 'w'), indent=1)
    print('reference written:', refdir)
if '--check' in args:
    want = json.load(open(os.path.join(refdir, 'fidelity-loaded.json' if LOAD else 'fidelity.json'))); bad = []
    if man['hash'] != want['sheets_hash']: bad.append('sheets changed: %s, approved %s' % (man['hash'], want['sheets_hash']))
    for id_, w in want['configs'].items():
        g = res.get(id_)
        if not g: bad.append(id_ + ': not measured'); continue
        if g['kept'] < w['kept'] - 0.05: bad.append('%s: detail kept %d%%, reference %d%%' % (id_, g['kept'] * 100, w['kept'] * 100))
        if g['diff'] > w['diff'] + 6: bad.append('%s: colour difference %.1f, reference %.1f' % (id_, g['diff'], w['diff']))
    print('REGRESSION' if bad else 'matches the approved reference', *bad, sep='\n  ')
    sys.exit(1 if bad else 0)
