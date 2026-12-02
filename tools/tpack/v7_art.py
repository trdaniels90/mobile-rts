#!/usr/bin/env python3
"""V7 Phase 2 vegetation artwork (Red_Horizon_V7_Vegetation_Pack: 36 RGBA PNGs at 4x, manifest.json with anchors), built
for the game (Copper Bluffs only, src/tpack.js tpackV7ArtLoad):
- pics/veg-v7.webp: every piece in one strip at 4 px a screen px (lossless, alpha), cleaned.
- tpack/veg-v7.json: { items: [[x, w, h, ox, oy]], kinds: { pine: [...], spruce, broadleaf, sapling, bush, grass },
  names: [...] }; ox, oy: the top left from the anchor (trunk base or ground contact), screen px.
Clean-up (the pieces are sheet crops with the background removed, README):
- the turf mound under each tree and sapling (a grass disc from its source picture) taken off round the trunk;
- the pale halo the background left on the edges: edge texels brighter than the solid texels next to them take their
  colour and are faded a little;
- the supplied cast shadow taken off and made again from the silhouette, as the V2 trees' are (tools/tpack/build.py
  shadow_under: down and to the right, flattened, 0.55 at most), so every tree in a wood casts the same kind of shadow
  and none is doubled or clipped (spruce_01 and spruce_03 came with blocky shadows). Bushes and grass get none here: the
  game lays a soft contact shadow under them.
Nothing is sharpened or stretched.
    python3 -I tools/tpack/v7_art.py <pack folder> <repo> [skip names...]
"""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

src, repo, skip = sys.argv[1], sys.argv[2], set(sys.argv[3:])
man = json.load(open(os.path.join(src, 'manifest.json')))['assets']
K = 4

def lum(a): return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11

def clean(a, kind, ax, ay):
    a = a.astype(float); al = a[..., 3]; L = lum(a); H, W = al.shape
    tall = kind in ('pine', 'spruce', 'broadleaf', 'sapling')
    # the supplied shadow: see-through and dark, or dark and outside the object's solid body
    solid = (al > 200) & (L > 40)
    body = nd.binary_closing(solid, iterations=2) | solid
    body = nd.binary_fill_holes(body)
    shadow = (al > 8) & ~nd.binary_dilation(body, iterations=1) & (L < 80)
    obj = (al > 24) & ~shadow
    if tall:
        # the turf: in a band round the foot, everything but the trunk (brown-grey, near the anchor's column)
        band = int(H * (0.075 if kind != 'sapling' else 0.09))
        ys, xs = np.mgrid[0:H, 0:W]
        rgb = a[..., :3]
        trunkish = (rgb[..., 0] > rgb[..., 1] * 0.86) & (np.abs(xs - ax) < W * (0.06 if kind != 'sapling' else 0.08))
        turf = obj & (ys > ay - band) & ~trunkish
        obj &= ~turf
        # the trunk stops at the anchor
        obj &= ys <= ay + 1
    # small specks left over
    lab, n = nd.label(obj)
    if n > 1:
        sz = nd.sum(obj, lab, range(1, n + 1)); obj = np.isin(lab, [i + 1 for i, s in enumerate(sz) if s >= max(6, 0.01 * sz.max())])
    out = np.zeros_like(a); out[obj] = a[obj]
    # the halo: edge texels (within 2 of the outside) brighter than the solid texels round them
    inner = nd.binary_erosion(obj, iterations=3) & (out[..., 3] > 200)
    edge = obj & ~nd.binary_erosion(obj, iterations=2)
    wsum = nd.uniform_filter(inner.astype(float), 9)
    mean = np.stack([nd.uniform_filter(out[..., c] * inner, 9) for c in range(3)], -1) / np.maximum(wsum[..., None], 1e-3)
    Lo, Lm = lum(out), lum(mean)
    bad = edge & (wsum > 0.02) & (Lo > Lm + 12)
    out[bad, :3] = mean[bad] * 0.92
    out[bad, 3] *= 0.75
    out[edge & ~bad, 3] = np.minimum(out[edge & ~bad, 3], 255)
    return out, obj

def shadow_under(rgba, solid, fx, fy, k=0.3, dx=0.6, alpha=0.5):   # (tools/tpack/build.py's, flatter and longer to the right, as the supplied shadows fell)
    H, W = solid.shape
    out = np.zeros((H, W), float)
    ys, xs = np.nonzero(solid)
    sy = fy + (ys - fy) * -k * 0.5
    sx = xs + (fy - ys) * dx
    ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
    out[sy[ok].astype(int), sx[ok].astype(int)] = 1
    out = nd.binary_closing(out > 0, iterations=2).astype(float)
    out = np.asarray(Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(float) / 255 * alpha
    res = rgba.copy(); a = res[..., 3] / 255; sh = out * (1 - a)
    res[..., :3] = res[..., :3] * a[..., None] / np.maximum(a + sh, 1e-6)[..., None]
    res[..., 3] = (a + sh) * 255
    return res

tiles, items, names, kinds = [], [], [], {}
X = 0
for m in man:
    f = m['file']; name = f[:-4]
    if name in skip: continue
    kind = 'grass' if m['kind'] in ('grass', 'tuft') else m['kind']
    a = np.asarray(Image.open(os.path.join(src, f)).convert('RGBA'))
    ax, ay = m['anchor']
    out, obj = clean(a, kind, ax, ay)
    H, W = obj.shape
    if kind in ('pine', 'spruce', 'broadleaf', 'sapling'):   # room to the right and below for the shadow
        pr, pb = int(W * 0.7), int(H * 0.12)
        big = np.zeros((H + pb, W + pr, 4)); big[:H, :W] = out
        bs = np.zeros((H + pb, W + pr), bool); bs[:H, :W] = obj
        out = shadow_under(big, bs, ax, ay)
    ys, xs = np.nonzero(out[..., 3] > 6)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    crop = out[y0:y1, x0:x1]
    pm = crop.copy(); pm[..., :3] *= pm[..., 3:4] / 255
    t = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBa').convert('RGBA')
    items.append([X, t.width, t.height, round((x0 - ax) / K, 2), round((y0 - ay) / K, 2)])
    kinds.setdefault(kind, []).append(len(names)); names.append(name); tiles.append(t); X += t.width + 2
strip = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, it in zip(tiles, items): strip.paste(t, (it[0], 0))
strip.save(os.path.join(repo, 'pics', 'veg-v7.webp'), lossless=True, method=6)
json.dump({'items': items, 'kinds': kinds, 'names': names}, open(os.path.join(repo, 'tpack', 'veg-v7.json'), 'w'))
print('veg-v7.webp', strip.size, os.path.getsize(os.path.join(repo, 'pics', 'veg-v7.webp')), {k: len(v) for k, v in kinds.items()})
