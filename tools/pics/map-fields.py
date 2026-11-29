#!/usr/bin/env python3
"""Ore and gem fields cut from a map picture (Copper Bluffs, maps/designs/bluffs.png; owner, 2026-11-29: "The fields need
to match the image"): the crystals of one field of each picked out by colour (gold nuggets; red, blue, violet, cyan and green
stones), on a clear ground, then cut into cells by tools/pics/cut-field.py (CLEAR, CORNERS: the diamond of N x N cells
inside the field, at the picture's own scale, 30 px a cell across).
    python3 tools/pics/map-fields.py <repo>     writes pics/ore-bluffs.webp and pics/gems-bluffs.webp
"""
import sys, os, subprocess, colorsys, tempfile
import numpy as np
from PIL import Image
from scipy import ndimage as nd

repo = sys.argv[1]
im = np.asarray(Image.open(repo + '/maps/designs/bluffs.png').convert('RGB')).astype(float)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
mx, mn = im.max(2), im.min(2); sat = (mx - mn) / np.maximum(mx, 1)
hue = np.zeros_like(mx); d = np.maximum(mx - mn, 1e-6)
hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
# (name, field centre (picture px), half width A (half height A / 2), N cells, crystal mask)
gold = (r > 150) & (g > 115) & (b < 110) & (r - b > 75) & (hue > 38) & (hue < 62) & (sat > 0.45)
gold = nd.binary_closing(gold, iterations=1)
gem = ~((hue > 40) & (hue < 105) & (sat > 0.35)) & (mx >= 55)   # (anything not the yellow-green grass or its shadow)
gem = nd.binary_closing(gem, iterations=1)
for name, (cx, cy), A, N, mask in [('ore', (300, 122), 120, 8, gold), ('gems', (1300, 165), 112, 7, gem)]:
    m = mask.copy()
    if name == 'ore': m = nd.binary_dilation(m, iterations=1) & (sat > 0.25) & (hue < 62)   # (the nuggets' shaded edges)
    lab, n = nd.label(m)
    sizes = nd.sum(m, lab, range(1, n + 1))
    m = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= (6 if name == 'ore' else 3)])   # (specks)
    ys, xs = np.mgrid[0:im.shape[0], 0:im.shape[1]]
    m &= (np.abs(xs - cx) / (A * 1.05) + np.abs(ys - cy) / (A * 0.525)) <= 1   # inside the diamond (a little margin)
    rgba = np.dstack([im, m * 255.0]).astype(np.uint8)
    x0, x1, y0, y1 = int(cx - A - 8), int(cx + A + 8), int(cy - A / 2 - 30), int(cy + A / 2 + 8)
    crop = Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA')
    tmp = tempfile.mktemp(suffix='.png'); crop.save(tmp)
    corners = f'{cx - x0},{cy - A / 2 - y0},{cx + A - x0},{cy - y0},{cx - A - x0},{cy - y0}'
    out = subprocess.run([sys.executable, '-I', repo + '/tools/pics/cut-field.py', tmp, f'{repo}/pics/{name}-bluffs.webp', str(N), '3'],
                         env=dict(os.environ, CLEAR='1', DIL='0', CORNERS=corners), capture_output=True, text=True)
    print(name, int(m.sum()), 'crystal px', out.stdout.strip(), out.stderr.strip()[-300:])
    os.remove(tmp)
