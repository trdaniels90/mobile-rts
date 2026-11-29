#!/usr/bin/env python3
# Ore or gem cells from one of the owner's field pictures (ChatGPT; a diamond patch of ground with the crystals, on a clear
# background, seen at about RA2's angle): the patch is mapped onto N x N cells, and each cell cut out as it stands in the
# game's view (rot 45, elev 30), at K px a view px: the cell's own ground (its diamond), and above it the crystals that
# rise over the next cells. Four levels a cell for a field mined down: 3 has every crystal, 0 only a few (the others
# painted over with the ground round them, blurred).
#   python3 -I tools/pics/cut-field.py <picture.png> <out.webp> [N=4] [K=4]
#   DIL=0: crystals are not joined to their neighbours (a dense field). CORNERS=tx,ty,rx,ry,lx,ly: the patch's corners, instead of its picture's bounds (tools/pics/map-fields.py)
# The strip: for level in 0..3, for cell row j, cell column i: one tile TW x TH. Prints TW, TH, OX, OY (the tile's top left
# from the cell's north corner, view px).
import sys, json, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
src, out = sys.argv[1], sys.argv[2]
N = int(sys.argv[3]) if len(sys.argv) > 3 else 4
K = int(sys.argv[4]) if len(sys.argv) > 4 else 4
im = Image.open(src).convert('RGBA'); a = np.asarray(im).astype(float) / 255
al = a[..., 3] > 0.5
ys, xs = np.nonzero(al); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
import os
CLEAR = os.environ.get('CLEAR') == '1'   # (a picture of loose crystals on a clear background: no ground of its own; a mined crystal just goes)
ins = 0.04 if CLEAR else 0.16   # (inset: the patch's ragged rim is not used)
T = (cx, y0 + (y1 - y0) * ins); R = (x1 - (x1 - x0) * ins, cy); L = (x0 + (x1 - x0) * ins, cy)
if os.environ.get('CORNERS'):   # the patch's top, right and left corners given (picture px): a field cut from a map picture
    v = [float(t) for t in os.environ['CORNERS'].split(',')]; T, R, L = (v[0], v[1]), (v[2], v[3]), (v[4], v[5])
Wd = N * 24
c = s = np.sqrt(0.5); F = 0.5
toV = lambda x, y: (x * c - y * s, (x * s + y * c) * F)
P = np.array([T, R, L], float); V = np.array([toV(0, 0), toV(Wd, 0), toV(0, Wd)])
A = np.linalg.solve(np.c_[P, np.ones(3)], V)          # picture -> view
Mi = np.linalg.inv(np.r_[A.T, [[0, 0, 1]]])             # view -> picture
rgb = a[..., :3]; mx, mn = rgb.max(2), rgb.min(2); sat = (mx - mn) / (mx + 1e-6)
crystal = al.copy() if CLEAR else (sat > 0.45) & (mx > 0.45) & al
crystal = nd.binary_opening(crystal, iterations=1)
DIL = int(os.environ.get('DIL', '2'))   # (crystals this close are one; 0 for a dense field, whose crystals all touch)
lab, n = nd.label(nd.binary_dilation(crystal, iterations=DIL) if DIL else crystal)
if CLEAR and not DIL:   # (a dense field: each crystal piece split where cell borders cross it, each part drawn by its own cell)
    yy, xx = np.mgrid[0:lab.shape[0], 0:lab.shape[1]]
    VX = xx * A[0, 0] + yy * A[1, 0] + A[2, 0]; VY = xx * A[0, 1] + yy * A[1, 1] + A[2, 1]
    WX, WY = VX * c + (VY / F) * s, -VX * s + (VY / F) * c
    cell = np.clip(WX // 24, 0, N - 1) + np.clip(WY // 24, 0, N - 1) * N
    lab = np.where(lab > 0, lab * N * N + cell.astype(int) + 1, 0)
    u, inv = np.unique(lab, return_inverse=True); lab = inv.reshape(lab.shape); n = len(u) - 1
rank = np.random.RandomState(7).rand(n + 1)
owner = {}
if CLEAR:   # each crystal drawn by one cell only: the one its foot (lowest point) stands in (two cells drawing it doubled it on hills)
    for L in range(1, n + 1):
        ys_, xs_ = np.nonzero((lab == L) & crystal)
        if not len(ys_): continue
        k = ys_.argmax(); vx, vy = np.array([xs_[k], ys_[k], 1.0]) @ A
        wx_, wy_ = vx * c + (vy / F) * s, -vx * s + (vy / F) * c
        owner[L] = (int(np.clip(wx_ // 24, 0, N - 1)), int(np.clip(wy_ // 24, 0, N - 1)))
ground = Image.fromarray((np.where(crystal[..., None], 0, rgb) * 255).astype(np.uint8))
gmask = Image.fromarray((~crystal * 255).astype(np.uint8))
gb = np.asarray(ground.filter(ImageFilter.GaussianBlur(10))).astype(float) / 255
mb = np.asarray(gmask.filter(ImageFilter.GaussianBlur(10))).astype(float)[..., None] / 255
fill = gb / np.maximum(mb, 1e-3)
dW = 24 * c * 2   # a cell's diamond, view px wide
UP = 16           # room above the cell for crystals
OX, OY = -dW / 2 - 4, -UP
TW, TH = int(np.ceil((dW + 8) * K)), int(np.ceil((24 * F * 2 / 2 * 2 + UP + 4) * K))
tiles = []
for lv in range(4):
    keep = rank < [0.3, 0.55, 0.8, 1.01][lv]
    keepm = keep[lab] & crystal
    gone = crystal & ~keepm
    pic = np.where(gone[..., None], fill, rgb)
    picA = np.dstack([pic, np.where(gone[..., None], 0.0, a[..., 3:4]) if CLEAR else a[..., 3:4]])
    cr = Image.fromarray((np.clip(keepm.astype(float), 0, 1) * 255).astype(np.uint8))
    pimg = Image.fromarray((np.clip(picA, 0, 1) * 255).astype(np.uint8), 'RGBA')
    for j in range(N):
        for i in range(N):
            # the cell's north corner in view px: the tile's origin
            nx, ny = toV(i * 24, j * 24)
            # tile pixel (u, v) -> view (nx + OX + u / K, ny + OY + v / K) -> picture
            Tt = Mi @ np.array([[1 / K, 0, nx + OX], [0, 1 / K, ny + OY], [0, 0, 1]])
            d = (Tt[0, 0], Tt[0, 1], Tt[0, 2], Tt[1, 0], Tt[1, 1], Tt[1, 2])
            t = np.asarray(pimg.transform((TW, TH), Image.AFFINE, d, resample=Image.BICUBIC)).astype(float)
            m = np.asarray(cr.transform((TW, TH), Image.AFFINE, d, resample=Image.BILINEAR)).astype(float) / 255
            # the cell's diamond in the tile (ground), crystals anywhere
            vv, uu = np.mgrid[0:TH, 0:TW]; X = OX + uu / K; Y = OY + vv / K
            wx = (X / c + Y / (s * F) * 0.5 * s / s) if False else None
            # back to world (relative to the cell's north corner): x = X*c + Y/F*s ... invert toV
            wxp = (X * c + (Y / F) * s); wyp = (-X * s + (Y / F) * c)
            inside = (wxp >= -0.6) & (wxp <= 24.6) & (wyp >= -0.6) & (wyp <= 24.6)
            if CLEAR:   # only this cell's own crystals, whole
                mine = np.isin(lab, [L for L, ij in owner.items() if ij == (i, j)]) & keepm
                mm = np.asarray(Image.fromarray((mine * 255).astype(np.uint8)).transform((TW, TH), Image.AFFINE, d, resample=Image.BILINEAR)).astype(float) / 255
                alpha = mm * (t[..., 3] / 255)
            else:
                alpha = np.maximum(inside * (t[..., 3] / 255), m * (t[..., 3] / 255))
            t[..., 3] = alpha * 255
            tiles.append(Image.fromarray(np.clip(t, 0, 255).astype(np.uint8), 'RGBA'))
strip = Image.new('RGBA', (TW * N * N, TH * 4))
for k, t in enumerate(tiles): strip.paste(t, ((k % (N * N)) * TW, (k // (N * N)) * TH))
strip.save(out, lossless=True, method=6)
print(json.dumps({'N': N, 'K': K, 'TW': TW, 'TH': TH, 'OX': round(OX, 3), 'OY': OY}))
