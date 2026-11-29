"""Canvas check for rendered vehicle pictures (a preview or production directory): clipping, pivot, and texture memory.
  python tools/blender/preview/canvas_check.py <dir> <R> [<canvas game px>]
Clipping: any picture (or shadow layer) with visible pixels on its outer border would be cut off by the canvas.
Pivot: the picture's centre is the unit's ground position (the camera looks through the world origin, where the model's
root sits); reported here is how far the visible box's centre sits from it, which is the per-frame offset a packed sheet
must store (sprites-hd style: trimmed frame + offset).
Memory: a full canvas per frame against frames trimmed to the union of picture and shadow boxes, for 32 facings."""
import sys, glob, os
from PIL import Image
d, R = sys.argv[1], int(sys.argv[2]); CAN = int(sys.argv[3]) if len(sys.argv) > 3 else 48
rows, worst, area = [], 0, []
for f in sorted(glob.glob(os.path.join(d, 'dir*_*.png'))):
    if f.endswith('_shadow.png'): continue
    im = Image.open(f).getchannel('A'); sh = Image.open(f[:-4] + '_shadow.png').getchannel('A')
    W, H = im.size
    def edge_max(a):
        px = a.load()
        return max([px[x, 0] for x in range(W)] + [px[x, H - 1] for x in range(W)] + [px[0, y] for y in range(H)] + [px[W - 1, y] for y in range(H)])
    bb = im.point(lambda v: 255 if v > 4 else 0).getbbox(); sb = sh.point(lambda v: 255 if v > 4 else 0).getbbox()
    u = (min(bb[0], sb[0]), min(bb[1], sb[1]), max(bb[2], sb[2]), max(bb[3], sb[3]))
    margin = min(u[0], u[1], W - u[2], H - u[3]) / R                            # (game px of free canvas left)
    cx, cy = (bb[0] + bb[2]) / 2 / R - W / 2 / R, (bb[1] + bb[3]) / 2 / R - H / 2 / R
    rows.append((os.path.basename(f)[:-4], edge_max(im), edge_max(sh), (u[2] - u[0]) / R, (u[3] - u[1]) / R, margin, cx, cy))
    area.append((u[2] - u[0]) * (u[3] - u[1])); worst = max(worst, edge_max(im), edge_max(sh))
print('%-10s %6s %6s %8s %8s %8s %14s' % ('picture', 'edgeA', 'edgeSh', 'w (gpx)', 'h (gpx)', 'margin', 'box centre (gpx)'))
for r in rows: print('%-10s %6d %6d %8.1f %8.1f %8.1f   (%+.1f, %+.1f)' % r)
full = (CAN * R) ** 2 * 4; trim = sum(area) / len(area) * 4
print('clipping: %s (largest alpha on any border: %d)' % ('none' if worst == 0 else 'YES', worst))
print('smallest free margin: %.1f game px' % min(r[5] for r in rows))
print('per frame at R %d: full %dx%d canvas %.0f KB; trimmed (mean of these views) %.0f KB' % (R, CAN * R, CAN * R, full / 1024, trim / 1024))
for layers in (2, 5):
    print('32 facings x %d layers: full canvas %.1f MB, trimmed %.1f MB (RGBA, uncompressed in memory)' % (layers, 32 * layers * full / 2**20, 32 * layers * trim / 2**20))
