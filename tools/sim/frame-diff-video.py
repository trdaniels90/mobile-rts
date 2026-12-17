# Compares two frame-bench.js video clips frame by frame (made with --keep, e.g. --move with and without --off): the battle
# and the camera path are the same in both, so what differs is the drawing. Pixels whose colour differs by more than 12 in
# the battlefield (the debug overlay's box at the bottom left left out), per frame; the worst frames saved side by side.
#   python3 tools/sim/frame-diff-video.py <dirA> <dirB> <out.png> [field width px]
import os, sys
import numpy as np
from PIL import Image
a, b, out = sys.argv[1:4]
fw = int(sys.argv[4]) if len(sys.argv) > 4 else 3486
fs = sorted(f for f in os.listdir(a) if f.endswith('.png') and os.path.exists(os.path.join(b, f)))
res = []
for f in fs:
    A = np.asarray(Image.open(os.path.join(a, f)).convert('RGB')).astype(np.int16)[:, :fw]
    B = np.asarray(Image.open(os.path.join(b, f)).convert('RGB')).astype(np.int16)[:, :fw]
    d = np.abs(A - B).max(2) > 12
    d[int(d.shape[0] * 0.86):, :int(fw * 0.26)] = False   # (the debug overlay: fps and memory text)
    res.append((int(d.sum()), f))
n = [r[0] for r in res]
print(f'{len(n)} frames: median {int(np.median(n))} px, p90 {int(np.percentile(n, 90))}, max {max(n)} ({max(res)[1]}) of {fw * A.shape[0]} px')
worst = sorted(res)[-1][1]
Image.fromarray(np.concatenate([np.asarray(Image.open(os.path.join(a, worst)).convert('RGB')), np.asarray(Image.open(os.path.join(b, worst)).convert('RGB'))], 1)).resize((3840, 1080)).save(out)
