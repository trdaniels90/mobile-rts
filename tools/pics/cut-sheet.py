#!/usr/bin/env python3
# Single objects (trees, rocks) from one of the owner's sprite sheets (ChatGPT; plain grey background, space between them,
# lit from the top left, each casting its shadow down to the right): each cut out with its shadow (kept as black, partly
# see-through), scaled so the sheet's `ref` px make `view` view px, packed into one strip, at K px a view px.
#   python3 -I tools/pics/cut-sheet.py <sheet.png> <out.webp> <ref px> <view px> [K=4]
# Prints a JSON list, left to right then top to bottom: [x, w, h, ox, oy, kind] for each: its place in the strip (px),
# size, the offset from its foot (the bottom of its trunk or base) to its top left in view px, and 'pine' / 'tree' by shape.
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, out, ref, view = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
K = int(sys.argv[5]) if len(sys.argv) > 5 else 4
im = np.asarray(Image.open(src).convert('RGB')).astype(float) / 255
H, W, _ = im.shape
bg = np.median(np.r_[im[:20].reshape(-1, 3), im[-20:].reshape(-1, 3), im[:, :20].reshape(-1, 3), im[:, -20:].reshape(-1, 3)], 0)
mx, mn = im.max(2), im.min(2); sat = (mx - mn) / (mx + 1e-6); lum = im @ np.array([0.3, 0.59, 0.11]); bl = bg @ np.array([0.3, 0.59, 0.11])
loc_sd = np.sqrt(np.maximum(0, nd.uniform_filter(lum ** 2, 5) - nd.uniform_filter(lum, 5) ** 2))   # (texture: grey rock on the grey sheet)
obj = (sat > 0.16) | (np.abs(im - bg).max(2) > 0.22) | (loc_sd > 0.035)
obj = nd.binary_erosion(nd.binary_fill_holes(nd.binary_closing(obj, iterations=2)), iterations=2)   # (less the sheet's grey rim)
obj = nd.binary_opening(obj, iterations=1)
lab, n = nd.label(nd.binary_dilation(obj, iterations=6))   # (loose pebbles round a pile belong to it)
sizes = nd.sum(obj, lab, range(1, n + 1))
keep = [i + 1 for i in np.argsort(-sizes) if sizes[i] > 0.15 * sizes.max()]
shadow = (~obj) & (sat < 0.12) & (lum < bl * 0.96)
dark = np.clip((1 - lum / bl - 0.04) * 1.5, 0, 0.6) * shadow
items = []
for L in keep:
    m = (lab == L) & obj
    ys, xs = np.nonzero(m)
    y1 = ys.max(); bottom = ys > y1 - (y1 - ys.min()) * 0.06
    fx, fy = float(np.median(xs[bottom])), float(y1)
    items.append((ys.min(), xs.min(), m, fx, fy, xs.min(), xs.max(), ys.min()))
rows = sorted(items, key=lambda t: t[0])
# group into rows (tops within a third of the tallest's height), each left to right
h0 = max(t[4] - t[7] for t in items); ordered = []; cur = []
for t in sorted(items, key=lambda t: t[4]):
    if cur and t[4] - cur[0][4] > h0 * 0.5: ordered += sorted(cur, key=lambda t: t[1]); cur = []
    cur.append(t)
ordered += sorted(cur, key=lambda t: t[1])
s = view / ref * K
tiles, meta, X = [], [], 0
for (_, _, m, fx, fy, x0, x1, ytop) in ordered:
    # its box: the object, and its shadow to the right and below the foot
    bx0, bx1 = int(x0) - 4, int(min(W, x1 + (x1 - x0) * 0.6 + 10)); by0, by1 = int(ytop) - 4, int(min(H, fy + (x1 - x0) * 0.35 + 8))
    sub = np.zeros((by1 - by0, bx1 - bx0, 4))
    mm = m[by0:by1, bx0:bx1]; dk = dark[by0:by1, bx0:bx1] * (~(lab[by0:by1, bx0:bx1] > 0) | ~obj[by0:by1, bx0:bx1])
    others = (lab[by0:by1, bx0:bx1] > 0) & obj[by0:by1, bx0:bx1] & ~mm
    dk = dk * ~nd.binary_dilation(others, iterations=6)
    sub[..., :3] = np.where(mm[..., None], im[by0:by1, bx0:bx1], 0); sub[..., 3] = np.where(mm, 1.0, dk)
    sub[..., :3] *= sub[..., 3:4]
    w, h = max(1, round(sub.shape[1] * s)), max(1, round(sub.shape[0] * s))
    t = Image.fromarray((np.clip(sub, 0, 1) * 255).astype(np.uint8), 'RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    tiles.append(t)
    wd, ht = (x1 - x0) / (fy - ytop), 0
    meta.append([X, w, h, round((bx0 - fx) * view / ref, 2), round((by0 - fy) * view / ref, 2), 'pine' if (x1 - x0) / (fy - ytop) < 0.62 else 'tree'])
    X += w + 2
strip = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, mt in zip(tiles, meta): strip.paste(t, (mt[0], 0))
strip.save(out, lossless=True, method=6)
print(json.dumps(meta))
