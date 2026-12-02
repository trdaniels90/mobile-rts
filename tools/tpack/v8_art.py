#!/usr/bin/env python3
"""V8 Phase 2 ground textures (V8_ground_asset_pack: grass_v8, road_earth_v8, worn_grass_v8, 1024 x 1024 seamless tiles)
built for the game (Copper Bluffs only; gl.js swaps them into existing slots, src/tpack.js tpackV8P2):
- textures/v8/grass.webp, road.webp, worn.webp: 512 x 512 (the game's texture size), quality 92.
Seam repair: the supplied tiles carry a faint light line where they wrap (their outer 1-2 px rows and columns lighter than
the texels inside, a resampling edge): the outer SEAM px on each side are replaced by a blend running from the texels just
inside one edge to those just inside the other, so the wrap is as smooth as the inside. Nothing else is changed (no
colour grade, no sharpening): the game's shader grades them.
    python3 -I tools/tpack/v8_art.py <pack folder> <repo>
"""
import sys, os
import numpy as np
from PIL import Image

src, repo = sys.argv[1], sys.argv[2]
SEAM = 3
out = os.path.join(repo, 'textures', 'v8'); os.makedirs(out, exist_ok=True)

def fix_axis(a):   # along axis 0: the rows [-SEAM, SEAM) round the wrap made a blend of row SEAM-... (inside) on either side
    a = a.copy(); n = a.shape[0]
    lo, hi = a[n - SEAM - 1].copy(), a[SEAM].copy()   # the last good row before the wrap, the first good row after it
    span = 2 * SEAM + 1
    for k in range(2 * SEAM):   # rows n-SEAM .. n-1, 0 .. SEAM-1
        t = (k + 1) / span
        row = (n - SEAM + k) % n
        a[row] = lo * (1 - t) + hi * t
    return a

def seam_stats(a):
    inner = np.abs(np.diff(a, axis=1)).mean(); sx = np.abs(a[:, 0] - a[:, -1]).mean()
    return round(sx, 1), round(inner, 1)

for f, name in [('grass_v8.png', 'grass'), ('road_earth_v8.png', 'road'), ('worn_grass_v8.png', 'worn')]:
    a = np.asarray(Image.open(os.path.join(src, f)).convert('RGB')).astype(float)
    before = seam_stats(a)
    a = fix_axis(a); a = np.transpose(fix_axis(np.transpose(a, (1, 0, 2))), (1, 0, 2))
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
    b = np.asarray(im).astype(float)
    im.save(os.path.join(out, name + '.webp'), quality=92, method=6)
    print(name, 'seam/inner before', before, 'after (512)', seam_stats(b), 'mean', b.reshape(-1, 3).mean(0).round(), os.path.getsize(os.path.join(out, name + '.webp')))
