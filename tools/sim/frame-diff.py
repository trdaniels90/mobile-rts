# Compares screenshots of one held moment (tools/sim/frame-bench.js ab): how many pixels differ between the new and the old drawing,
# against the noise floor (each drawing twice: what changes between two frames anyway, flickering fires and the like).
#   python3 tools/sim/frame-diff.py <out dir> <tag> [zooms] [field width px]     -> per zoom: changed pixels new/old and new/new2, and a picture of where
import sys, os
import numpy as np
from PIL import Image
out, tag = sys.argv[1], sys.argv[2]
zs = sys.argv[3].split(',') if len(sys.argv) > 3 else ['0', '1', '2', '3']
# Only the battlefield: the sidebar's radar repaints in strips over several frames. Default: 2324 CSS px at 1.5.
fw = int(sys.argv[4]) if len(sys.argv) > 4 else 3486
ok = True
for z in zs:
    f = lambda n: os.path.join(out, f'ab-{tag}-z{z}-{n}.png')
    if not os.path.exists(f('new')): continue
    a, b, c, e = (np.asarray(Image.open(f(n)).convert('RGB')).astype(int)[:, :fw] for n in ('new', 'old', 'new2', 'old2'))
    df = lambda x, y: np.abs(x - y).max(axis=2) > 8
    d_old = df(a, b)
    d_noise = df(a, c) | df(b, e)
    only = d_old & df(c, e) & ~d_noise   # new differs from old in both pairs, where each draws the same twice
    n = a.shape[0] * a.shape[1]
    print(f'z{z}: new vs old {d_old.sum()} px ({d_old.sum() / n * 100:.3f}%), new vs new {d_noise.sum()} px, differing beyond the noise {only.sum()} px')
    if only.sum() > 50: ok = False
    m = np.zeros(a.shape, np.uint8); m[d_noise] = [80, 80, 80]; m[only] = [255, 0, 255]
    Image.fromarray((a * 0.35).astype(np.uint8) | m).save(os.path.join(out, f'ab-{tag}-z{z}-diff.png'))
print('PASS' if ok else 'CHECK the diff pictures')
