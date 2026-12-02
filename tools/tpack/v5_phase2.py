#!/usr/bin/env python3
"""V5 Phase 2 cliff artwork (V5_cliff_assets: cliff_v5_color, cliff_v5_relief, cliff_v5_rim, scree_v5, boulder_v5_01-08)
built for the game (Copper Bluffs only):
- tpack/cliff_v5.js: TPACK_CLIFF_V5 (the colour band, unlit, 588 x 120 RGB: the face's 4.9 x height repeat),
  TPACK_RELIEF_V5 (the relief, 588 x 120, one byte a texel, white forward), TPACK_RIM_V5 (the rim strip, 588 x 36 RGB) and
  TPACK_SCREE_V5 (the scree tile, 256 x 256 RGB), all base64. In a script, not pictures: the crags and ground are made in
  the bake from file://, where a fetched picture is not allowed.
- pics/boulders-v5.webp: the 8 boulders in a strip at 4 px a screen px, each with a soft shadow down and right (they have
  their own light, no shadow), and tpack/boulders-v5.json: [x, w, h, ox, oy] from the boulder's front foot (screen px).
    python3 -I tools/tpack/v5_phase2.py <V5 folder> <repo>
"""
import sys, os, json, base64, glob
import numpy as np
from PIL import Image, ImageFilter
src, repo = sys.argv[1], sys.argv[2]
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).astype(np.uint8).tobytes()).decode()
col = np.asarray(Image.open(os.path.join(src, 'cliff_v5_color.png')).convert('RGB').resize((588, 120), Image.LANCZOS))
rel = np.asarray(Image.open(os.path.join(src, 'cliff_v5_relief.png')).convert('L').resize((588, 120), Image.LANCZOS))
rim = np.asarray(Image.open(os.path.join(src, 'cliff_v5_rim.png')).convert('RGB').resize((588, 36), Image.LANCZOS))
scr = np.asarray(Image.open(os.path.join(src, 'scree_v5.png')).convert('RGB').resize((256, 256), Image.LANCZOS))
js = ["'use strict';", "// V5 Phase 2 cliff artwork (tools/tpack/v5_phase2.py; Copper Bluffs only, src/tpack.js tpackV5Tex).",
      "const TPACK_CLIFF_V5 = { w: 588, h: 120, b64: '%s' };" % b64(col),
      "const TPACK_RELIEF_V5 = { w: 588, h: 120, ch: 1, b64: '%s' };" % b64(rel),
      "const TPACK_RIM_V5 = { w: 588, h: 36, b64: '%s' };" % b64(rim),
      "const TPACK_SCREE_V5 = { w: 256, h: 256, b64: '%s' };" % b64(scr)]
open(os.path.join(repo, 'tpack', 'cliff_v5.js'), 'w').write('\n'.join(js) + '\n')

# boulders: cropped, a shadow laid down and right, scaled so the widest is 46 screen px (near the rock piles' 52)
K, items, tiles = 4, [], []
files = sorted(glob.glob(os.path.join(src, 'boulder_v5_*.png')))
crops = [Image.open(f).convert('RGBA') for f in files]
from scipy import ndimage as nd
def body(c):   # (only the boulder: the largest piece and what lies within 4 px of it; slivers and specks off the source sheet go)
    a = np.asarray(c).copy(); m = a[..., 3] > 20
    lab, n = nd.label(nd.binary_dilation(m, iterations=4)); sz = nd.sum(m, lab, range(1, n + 1))
    keep = (lab == 1 + int(np.argmax(sz))) & m; a[..., 3] = np.where(keep, a[..., 3], 0)
    im = Image.fromarray(a, 'RGBA'); return im.crop(im.getbbox())
crops = [body(c) for c in crops]
sc = 46 * K / max(c.width for c in crops)
X = 0
for c in crops:
    a = np.asarray(c).astype(float); al = a[..., 3] / 255; H, W = al.shape
    padR, padB = int(W * 0.35), int(H * 0.2)
    big = np.zeros((H + padB, W + padR, 4)); big[:H, :W] = a
    sh = np.zeros((H + padB, W + padR))
    ys, xs = np.nonzero(al > 0.5); fy = ys.max()
    for k in range(1, 12):   # the silhouette slid down and right, flattened: a soft shadow on the ground
        dx, dy = int(k * W * 0.022), int(k * H * 0.012)
        sh[dy:dy + H, dx:dx + W] = np.maximum(sh[dy:dy + H, dx:dx + W], al * (1 - k / 13))
    sh = np.asarray(Image.fromarray((sh * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(float) / 255 * 0.5
    A = big[..., 3] / 255; S = sh * (1 - A)
    big[..., :3] = big[..., :3] * (A / np.maximum(A + S, 1e-6))[..., None]; big[..., 3] = (A + S) * 255
    pm = big.copy(); pm[..., :3] *= pm[..., 3:4] / 255
    w, h = max(1, round(big.shape[1] * sc)), max(1, round(big.shape[0] * sc))
    t = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    fx = float(np.median(xs[ys > fy - H * 0.06]))
    items.append([X, w, h, round(-fx * sc / K, 2), round(-fy * sc / K, 2)]); tiles.append(t); X += w + 2
strip = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, m in zip(tiles, items): strip.paste(t, (m[0], 0))
strip.save(os.path.join(repo, 'pics', 'boulders-v5.webp'), lossless=True, method=6)
json.dump(items, open(os.path.join(repo, 'tpack', 'boulders-v5.json'), 'w'))
print('cliff_v5.js', os.path.getsize(os.path.join(repo, 'tpack', 'cliff_v5.js')), 'boulders', strip.size, items)
