#!/usr/bin/env python3
# A structure from a painted picture (the owner's own, e.g. made with ChatGPT; see "Painted pictures" in docs/NOTES.md):
# cut out of its background, warped onto the game's view, its shadow on the grass kept, the side's blue marked.
#   python3 -I tools/pics/cut.py <picture.png> <repo> <type> <faction> <cells wide> <cells deep> [seed_x seed_y]
# The picture: one structure on a concrete slab on plain grass, seen at RA2's 2:1 angle or near it. The slab's left, right
# and bottom corners are found from the cut-out (the region joined to the seed point, default the middle of the picture's
# lower third). Writes <repo>/pics/<type>_<faction>.webp and _mask.webp and prints the PIC_STRUCTS entry (models.js).
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, repo, typ, fac, cw, ch = sys.argv[1:7]
cw, ch = int(cw), int(ch)
im = np.asarray(Image.open(src).convert('RGB')).astype(float) / 255
H, W, _ = im.shape
seed = (int(sys.argv[8]), int(sys.argv[7])) if len(sys.argv) > 8 else (int(H * 0.8), W // 2)
mx, mn = im.max(2), im.min(2); sat = (mx - mn) / (mx + 1e-6)
r, g, b = im[..., 0], im[..., 1], im[..., 2]; dd = mx - mn + 1e-9
hue = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) * 60
lum = im @ np.array([0.3, 0.59, 0.11])
grass = nd.binary_opening((hue > 35) & (hue < 110) & (sat > 0.22), iterations=1)
lab, n = nd.label(~grass)
comp = lab == lab[seed]
comp = nd.binary_fill_holes(nd.binary_closing(comp, iterations=2))
ys, xs = np.nonzero(comp)
L = (xs.min(), ys[xs.argmin()]); R = (xs.max(), ys[xs.argmax()]); B = (xs[ys.argmax()], ys.max())
yy, xx = np.mgrid[0:H, 0:W]
def below(p, q): return (yy - p[1]) - (q[1] - p[1]) / (q[0] - p[0]) * (xx - p[0]) > 3
comp &= ~((xx <= B[0]) & below(L, B)) & ~((xx >= B[0]) & below(B, R))
gm = grass & ~comp
lumS = nd.gaussian_filter(lum, 4)
num = nd.gaussian_filter(np.where(gm, lumS, 0), 40); den = nd.gaussian_filter(gm.astype(float), 40) + 1e-6
loc = num / den
near = nd.binary_dilation(comp, iterations=int(0.11 * W))
shadow_zone = (yy > L[1] - 0.85 * (B[1] - L[1])) & (xx > (L[0] + R[0]) / 2 + 0.07 * (R[0] - L[0]))   # (the light comes from the left)
dark = np.clip((1 - lumS / np.maximum(loc, 1e-3) - 0.16) * 2.2, 0, 0.6) * (gm & near & shadow_zone)
dark = nd.gaussian_filter(dark, 3) * (~comp)
blue = comp & (hue > 195) & (hue < 250) & (sat > 0.3)
rgba = np.zeros((H, W, 4)); rgba[..., :3] = np.where(comp[..., None], im, 0); rgba[..., 3] = np.where(comp, 1.0, dark)
# the game's view (src/voxel.js VIEW): rot 45, elev 30
c = s = np.sqrt(0.5); F = np.sin(np.radians(30))
toV = lambda x, y: (x * c - y * s, (x * s + y * c) * F)
P = np.array([L, B, R], float); V = np.array([toV(0, ch * 24), toV(cw * 24, ch * 24), toV(cw * 24, 0)])
A = np.linalg.solve(np.c_[P, np.ones(3)], V)
ys, xs = np.nonzero(rgba[..., 3] > 0.02)
pts = np.c_[xs, ys, np.ones(len(xs))] @ A
x0, y0 = pts.min(0) - 1; x1, y1 = pts.max(0) + 1
K, SS = 4, 2; KO = K * SS
OW, OH = int(np.ceil((x1 - x0) * KO)) // SS * SS, int(np.ceil((y1 - y0) * KO)) // SS * SS
Mi = np.linalg.inv(np.r_[A.T, [[0, 0, 1]]])
T = Mi @ np.array([[1 / KO, 0, x0], [0, 1 / KO, y0], [0, 0, 1]])
data = (T[0, 0], T[0, 1], T[0, 2], T[1, 0], T[1, 1], T[1, 2])
def warp(arr, mode): return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), mode).transform((OW, OH), Image.AFFINE, data, resample=Image.BICUBIC)
pm = rgba.copy(); pm[..., :3] *= pm[..., 3:4]
o = np.asarray(warp(pm, 'RGBA').resize((OW // SS, OH // SS), Image.LANCZOS)).astype(float)
a = o[..., 3:4] / 255; o[..., :3] = np.where(a > 0, o[..., :3] / np.maximum(a, 1e-6), 0)
Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').save(f'{repo}/pics/{typ}_{fac}.webp', lossless=True, method=6)
warp(np.where(blue, 1.0, 0), 'L').resize((OW // SS, OH // SS), Image.LANCZOS).save(f'{repo}/pics/{typ}_{fac}_mask.webp', lossless=True, method=6)
ang = np.degrees(np.arcsin(((B[1] - L[1]) + (B[1] - R[1])) / (R[0] - L[0])))
print(json.dumps({'corners': {'left': [int(L[0]), int(L[1])], 'bottom': [int(B[0]), int(B[1])], 'right': [int(R[0]), int(R[1])]}, 'picture_elev_deg': round(float(ang), 1)}))
print(f"PIC_STRUCTS: {typ}: {{ {fac}: {{ ox: {x0:.3f}, oy: {y0:.3f}, k: {K} }} }}")
