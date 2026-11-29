#!/usr/bin/env python3
"""Build the experimental terrain pack (tpack/) from the delivered Red Horizon terrain prototype (a folder of PNGs).

    python3 -I tools/tpack/build.py <pack folder> <repo>

The delivered files are not changed and the game's own assets are not touched: everything goes to <repo>/tpack/, which the
game uses only when the terrain pack is switched on (src/tpack.js). Writes:
- tpack/textures/<name>.webp: the seven ground textures, top-down as delivered, 1024 -> 512 (the size and names of the
  game's own textures/, so the shader's repeats and texture slots stay as they are).
- tpack/trees.webp, tpack/rocks.webp: sprite strips at 4 px a screen px, like pics/trees.webp and pics/rocks.webp.
- tpack/cliff.js: the cliff face band (470 x 96 RGB, base64), for look.js cliffRock3D (via src/tpack.js).
- tpack/defs.json: the strips' tables [x, w, h, ox, oy] (ox, oy: the top left from the foot, screen px), and which trees
  are pines.
Clean-up, because the sprites were cut from dark-background concept art: holes the dark background left inside crowns and
between rocks are filled with a shadow colour; stray specks are dropped; the trees are toned darker and less yellow (the
target picture's vegetation); a soft shadow is painted down and to the right (the light is from the upper left), as the
game's own sprites carry theirs. Bushes (tree_10, tree_11) are left out: the game has no ground-scatter slot for them.
"""
import sys, os, json, base64
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

src, repo = sys.argv[1], sys.argv[2]
# (V2, 2026-11-29: the pack is the standard look, so its files go straight to the game's own places: textures/, pics/trees.webp,
# pics/rocks.webp; the cliff face and tables to tpack/. V1 is in backup/assets-v1-2026-11-29/.)
out = os.path.join(repo, 'tpack'); os.makedirs(out, exist_ok=True)
TEXDIR, PICDIR = os.path.join(repo, 'textures'), os.path.join(repo, 'pics')
K = 4   # strip px a screen px

# ground textures: pack name -> the game's name
TEX = {'grass': 'grass-pic', 'dry_grass': 'drygrass-pic', 'stony_grass': 'grassrock-pic', 'dirt': 'dirt-pic',
       'sand': 'sand-pic', 'rubble': 'rocky-pic', 'water': 'water-pic'}
# V2's grass is already bright; it is only made a little less saturated toward the target picture's natural yellow-green
# (its grass averages about (108, 112, 37); V2's (107, 121, 14)).
GRADE = {'grass': lambda a: a * 0.85 + a.mean(2, keepdims=True) * 0.15 + np.array([4, -2, 14])}
for a, b in TEX.items():
    im = Image.open(os.path.join(src, a + '.png')).convert('RGB').resize((512, 512), Image.LANCZOS)
    if a in GRADE: im = Image.fromarray(np.clip(GRADE[a](np.asarray(im).astype(float)), 0, 255).astype(np.uint8))
    im.save(os.path.join(TEXDIR, b + '.webp'), quality=90, method=6)

def clean(path, fill, tone=None):
    a = np.asarray(Image.open(path).convert('RGBA')).astype(float)
    m = a[..., 3] > 40
    lab, n = nd.label(m); sizes = nd.sum(m, lab, range(1, n + 1))
    m = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= max(12, 0.02 * sizes.max())])   # (stray specks)
    solid = nd.binary_fill_holes(nd.binary_closing(m, iterations=2)) & nd.binary_dilation(m, iterations=1)
    holes = solid & ~m
    rgb = a[..., :3].copy()
    # a hole takes the shadow colour, a little of its neighbours' light mixed in
    near = nd.uniform_filter(rgb * m[..., None], (5, 5, 1)) / np.maximum(nd.uniform_filter(m.astype(float), 5)[..., None], 1e-3)
    rgb[holes] = near[holes] * 0.35 + np.array(fill) * 0.65
    al = np.where(solid, np.maximum(a[..., 3], 255 * (holes | m)), 0)
    al = np.where(m & ~holes, 255, al)
    if tone is not None: rgb = rgb * np.array(tone)
    ys, xs = np.nonzero(solid)
    return np.dstack([np.clip(rgb, 0, 255), al]), solid, (xs.min(), xs.max(), ys.min(), ys.max())

def foot(solid, box):
    x0, x1, y0, y1 = box
    rows = np.nonzero(solid[y1 - max(2, (y1 - y0) // 12):y1 + 1].any(1))[0]
    xs = np.nonzero(solid[y1 - max(2, (y1 - y0) // 12):y1 + 1].any(0))[0]
    return float(np.median(xs)), float(y1)

def shadow_under(rgba, solid, fx, fy, k=0.42, dx=0.72, alpha=0.55):   # (V2: longer and darker, down and to the right)
    """The silhouette laid down the ground away from the light: squashed to k of its height and slanted right."""
    H, W = solid.shape
    out = np.zeros((H, W), float)
    ys, xs = np.nonzero(solid)
    sy = fy + (ys - fy) * -k * 0.5   # (it falls toward the viewer and right; mostly flat)
    sx = xs + (fy - ys) * dx
    ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
    out[sy[ok].astype(int), sx[ok].astype(int)] = 1
    out = nd.binary_closing(out > 0, iterations=2).astype(float)
    out = np.asarray(Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(float) / 255 * alpha
    res = rgba.copy()
    a = res[..., 3] / 255
    sh = out * (1 - a)
    res[..., :3] = res[..., :3] * a[..., None] / np.maximum(a + sh, 1e-6)[..., None]
    res[..., 3] = (a + sh) * 255
    return res

def strip(items, scale, name, pad_r, pad_b, sk=0.42, sdx=0.55):
    tiles, meta, X = [], [], 0
    for rgba, solid, box in items:
        fx, fy = foot(solid, box)
        H, W = solid.shape
        big = np.zeros((H + pad_b, W + pad_r, 4)); big[:H, :W] = rgba
        bs = np.zeros((H + pad_b, W + pad_r), bool); bs[:H, :W] = solid
        big = shadow_under(big, bs, fx, fy, k=sk, dx=sdx)
        ys, xs = np.nonzero(big[..., 3] > 8)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        crop = big[y0:y1, x0:x1]
        w, h = max(1, round((x1 - x0) * scale * K)), max(1, round((y1 - y0) * scale * K))
        pm = crop.copy(); pm[..., :3] *= pm[..., 3:4] / 255
        t = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
        tiles.append(t); meta.append([X, w, h, round((x0 - fx) * scale, 2), round((y0 - fy) * scale, 2)]); X += w + 2
    S = Image.new('RGBA', (X, max(t.height for t in tiles)))
    for t, m in zip(tiles, meta): S.paste(t, (m[0], 0))
    S.save(os.path.join(PICDIR, name), lossless=True, method=6)
    return meta

# trees: tree_01..05 pines, 06, 07, 09 leafy, 08 a narrow tree (with the pines); darker and greener than delivered
TONE = (0.70, 0.86, 0.86)
# V2: trees 1-9 as in V1 (10 and 11 are bushes, not used), then 12-15, colour variants of the pines
TREE_FILES = list(range(1, 10)) + [12, 13, 14, 15]
PINE_TONE = (0.58, 0.76, 0.70)   # (the target picture's pines are a deep, cool green; its leafy trees lighter)
trees = [clean(os.path.join(src, 'tree_%02d.png' % i), (28, 44, 14), PINE_TONE if i in (1, 2, 3, 4, 5, 8, 12, 13, 14, 15) else TONE) for i in TREE_FILES]
heights = [b[3] - b[2] for _, _, b in trees]
tscale = 44 / max(heights[:5])   # the tallest pine 44 screen px, as the game's own
tmeta = strip(trees, tscale, 'trees.webp', 60, 20)
rocks = [clean(os.path.join(src, 'rock_%02d.png' % i), (46, 36, 28)) for i in range(1, 7)]
rscale = 52 / max(b[1] - b[0] for _, _, b in rocks)   # the widest pile 52 screen px across, near the game's own
rmeta = strip(rocks, rscale, 'rocks.webp', 40, 14, sk=0.06, sdx=0.6)   # (a low pile: its shadow close in at its right)

# the cliff face band
c = Image.open(os.path.join(src, 'cliff_face.png')).convert('RGB').resize((470, 96), Image.LANCZOS)
band = np.asarray(c).astype(float) * 0.9   # (cliffRock3D lifts it 1.12x)
b64 = base64.b64encode(np.clip(band, 0, 255).astype(np.uint8).tobytes()).decode()
open(os.path.join(out, 'cliff.js'), 'w').write("'use strict';\n// The terrain pack's cliff face (tools/tpack/build.py): 470 x 96 RGB.\nconst TPACK_CLIFF = { w: 470, h: 96, b64: '" + b64 + "' };\n")
json.dump({'trees': tmeta, 'pine': [0, 1, 2, 3, 4, 7, 9, 10, 11, 12], 'tree': [5, 6, 8], 'rocks': rmeta, 'treeScale': tscale, 'rockScale': rscale}, open(os.path.join(out, 'defs.json'), 'w'))
print('trees', [(m[1], m[2]) for m in tmeta], 'rocks', [(m[1], m[2]) for m in rmeta])
